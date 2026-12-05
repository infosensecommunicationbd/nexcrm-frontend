import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ROUTES } from '../../constants/routes';
import { BrowserFrame, CtaLink, EASE, LandingIcon, Reveal, SectionHeading } from './landingUi';
import { useLandingContent } from './landingContent';
import { SCREENSHOTS, SCREENSHOT_SIZE } from './landingAssets';

const CHECK = 'M4.5 12.75l6 6 9-13.5';
const ADVANCE_MS = 6000;

function Shot({ panel, ...props }) {
  return (
    <BrowserFrame>
      <img
        src={SCREENSHOTS[panel.image]}
        alt={panel.alt}
        width={SCREENSHOT_SIZE.width}
        height={SCREENSHOT_SIZE.height}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full"
        {...props}
      />
    </BrowserFrame>
  );
}

/**
 * "See NexCRM in Action": a tab per product area, each showing a real
 * screenshot with a short pitch. Advances on its own every few seconds; it
 * pauses while the pointer or keyboard focus is inside, and stops for good
 * once the visitor picks a tab. Under "reduce motion" the panels crossfade
 * instead of sliding.
 * All panels stay mounted and stacked over an invisible copy of the first
 * one, so the box is always exactly one screenshot tall — switching never
 * shifts the layout — and every image lazy-loads when the section appears.
 */
export default function ProductShowcase() {
  const { LANDING, SHOWCASE } = useLandingContent();
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [hovering, setHovering] = useState(false);
  const [locked, setLocked] = useState(false);
  const item = SHOWCASE[active];
  const paused = hovering || locked;

  useEffect(() => {
    if (paused) return undefined;
    const id = setInterval(() => setActive((current) => (current + 1) % SHOWCASE.length), ADVANCE_MS);
    return () => clearInterval(id);
  }, [paused]);

  const select = (index) => {
    setActive(index);
    setLocked(true);
  };

  return (
    <section
      id="product"
      aria-labelledby="product-title"
      className="scroll-mt-20 bg-slate-50 py-20"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocusCapture={() => setHovering(true)}
      onBlurCapture={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHovering(false); }}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="product-title" eyebrow={LANDING.SHOWCASE_EYEBROW} title={LANDING.SHOWCASE_TITLE} subtitle={LANDING.SHOWCASE_SUBTITLE} />

        <Reveal delay={0.1} className="-mx-4 mt-10 px-4 sm:mx-0 sm:px-0">
          <div role="tablist" aria-label={LANDING.SHOWCASE_TABS_LABEL} className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:justify-center">
            {SHOWCASE.map((tab, i) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`showcase-tab-${tab.key}`}
                aria-selected={i === active}
                aria-controls={`showcase-panel-${tab.key}`}
                onClick={() => select(i)}
                className={`relative shrink-0 overflow-hidden rounded-full px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 ${
                  i === active ? 'bg-primary-600 text-white shadow-sm' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-primary-50 hover:text-primary-700'
                }`}
              >
                {tab.label}
                {/* Fills across the active pill in step with the auto-advance; gone while paused. */}
                {i === active && !paused ? (
                  <motion.span
                    key={`${active}-${String(paused)}`}
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-white/70"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: ADVANCE_MS / 1000, ease: 'linear' }}
                  />
                ) : null}
              </button>
            ))}
          </div>
        </Reveal>

        <Reveal delay={0.15} className="mt-8 grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10">
          <div className="relative">
            {/* Invisible sizer — keeps the box the height of one framed screenshot at any width. */}
            <div aria-hidden="true" className="invisible">
              <Shot panel={SHOWCASE[0]} alt="" />
            </div>
            {SHOWCASE.map((panel, i) => {
              const isActive = i === active;
              return (
                <motion.div
                  key={panel.key}
                  role="tabpanel"
                  id={`showcase-panel-${panel.key}`}
                  aria-labelledby={`showcase-tab-${panel.key}`}
                  aria-hidden={!isActive}
                  className="absolute inset-0"
                  style={{ pointerEvents: isActive ? 'auto' : 'none', zIndex: isActive ? 1 : 0 }}
                  initial={false}
                  animate={reduce ? { opacity: isActive ? 1 : 0 } : { opacity: isActive ? 1 : 0, scale: isActive ? 1 : 0.985, y: isActive ? 0 : 10 }}
                  transition={{ duration: 0.45, ease: EASE }}
                >
                  <Shot panel={panel} />
                </motion.div>
              );
            })}
          </div>

          <div className="relative min-h-[16rem]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={item.key}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.3, ease: EASE }}
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-primary-500">{item.label}</p>
                <h3 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.description}</p>
                <ul className="mt-5 space-y-2.5">
                  {item.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
                        <LandingIcon d={CHECK} className="h-3 w-3" />
                      </span>
                      {point}
                    </li>
                  ))}
                </ul>
                <CtaLink to={ROUTES.SIGN_UP} className="mt-7">{LANDING.HERO_PRIMARY}</CtaLink>
              </motion.div>
            </AnimatePresence>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
