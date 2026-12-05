import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { animate, motion, useInView, useMotionValue, useReducedMotion, useScroll, useTransform } from 'framer-motion';

/*
 * Small presentational pieces shared by the landing page sections. The CTAs are
 * real links (crawlable, open-in-new-tab) styled like the shared Button — a
 * <Button> inside a <Link> would nest two interactive elements.
 *
 * Motion policy ("reduce, don't remove"): entrance reveals, crossfades and the
 * count-up always run — they are short and one-shot. The OS "reduce motion"
 * setting only switches off the continuous and scroll-linked motion (parallax,
 * drifting blobs, the ticker, floating cards, 3D tilts). Windows reports
 * "reduce" whenever its "Animation effects" toggle is off — which is the
 * default over Remote Desktop — so honouring it for everything left the page
 * looking static for a lot of ordinary visitors.
 */

export const EASE = [0.22, 1, 0.36, 1];
const VIEWPORT = { once: true, margin: '-60px 0px' };

const CTA_VARIANTS = {
  primary: 'bg-primary-600 text-white shadow-sm hover:bg-primary-700 hover:shadow-md active:bg-primary-800',
  secondary: 'border border-primary-600 bg-white text-primary-600 shadow-sm hover:bg-primary-200 hover:shadow-md active:bg-primary-100',
  // For the navy CTA band.
  outlineLight: 'border border-white/40 text-white hover:bg-white/10',
};

const CTA_SIZES = {
  md: 'h-10 px-4 text-sm font-medium',
  lg: 'h-12 px-6 text-sm font-semibold',
};

export function CtaLink({ to, href, variant = 'primary', size = 'md', className = '', children, ...props }) {
  const classes = `inline-flex items-center justify-center gap-2 rounded-lg transition-[background-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 active:translate-y-0 motion-reduce:transform-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 ${CTA_VARIANTS[variant] || CTA_VARIANTS.primary} ${CTA_SIZES[size] || CTA_SIZES.md} ${className}`;
  // Same-page anchors (e.g. "#product") are plain <a>s so the browser handles the scroll.
  if (href) {
    return <a href={href} className={classes} {...props}>{children}</a>;
  }
  return (
    <Link to={to} className={classes} {...props}>
      {children}
    </Link>
  );
}

export function LandingIcon({ d, className = 'h-5 w-5' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

export function SectionHeading({ eyebrow, title, subtitle, id }) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary-500">{eyebrow}</p>
      <h2 id={id} className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h2>
      {subtitle ? <p className="mt-4 text-base leading-relaxed text-slate-600">{subtitle}</p> : null}
    </Reveal>
  );
}

/**
 * Fades its content in the first time it scrolls into view, sliding from
 * `y` (default: up from below) and/or `x` (slide in from a side).
 */
export function Reveal({ as = 'div', delay = 0, x = 0, y = 24, className = '', children, ...props }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, x, y }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={VIEWPORT}
      transition={{ duration: 0.6, ease: EASE, delay }}
      {...props}
    >
      {children}
    </Tag>
  );
}

/**
 * Scroll-linked offset for a gentle parallax: returns a motion value that runs
 * from +distance (element entering at the bottom) to −distance (leaving at the
 * top). Attach `ref` to the section being scrolled past and put the value on an
 * inner `motion.div`'s `style.y`. Stays at 0 under "reduce motion".
 */
export function useParallax(ref, distance = 40) {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [distance, -distance]);
  const still = useMotionValue(0);
  return reduce ? still : y;
}

/** Counts a numeric stat up from 0 when it scrolls into view ("12" → 0…12). */
export function CountUp({ value, className = '' }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-40px 0px' });
  const text = String(value);
  const target = Number.parseInt(text, 10);
  const numeric = Number.isFinite(target);
  const suffix = numeric ? text.replace(/^\d+/, '') : '';
  const [current, setCurrent] = useState(numeric ? 0 : target);

  useEffect(() => {
    if (!numeric || !inView) return undefined;
    const controls = animate(0, target, { duration: 1.4, ease: EASE, onUpdate: (v) => setCurrent(Math.round(v)) });
    return () => controls.stop();
  }, [inView, numeric, target]);

  return (
    <span ref={ref} className={className}>
      {numeric ? `${current}${suffix}` : text}
    </span>
  );
}

/** Slow-drifting blurred blob for section backgrounds (static under reduced motion). */
export function Blob({ className = '', dx = 30, dy = 20, duration = 18 }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      aria-hidden="true"
      className={`pointer-events-none absolute rounded-full blur-3xl ${className}`}
      animate={reduce ? undefined : { x: [0, dx, 0], y: [0, dy, 0] }}
      transition={{ duration, repeat: Infinity, ease: 'easeInOut' }}
    />
  );
}

// Staggered version for grids/lists: the group drives the timing, each item
// animates in turn. Items must be direct children (or pass variants through).
const GROUP_VARIANTS = { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.1 } } };
const ITEM_VARIANTS = { hidden: { opacity: 0, y: 22 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } } };

export function RevealGroup({ as = 'div', className = '', children, ...props }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag className={className} variants={GROUP_VARIANTS} initial="hidden" whileInView="show" viewport={VIEWPORT} {...props}>
      {children}
    </Tag>
  );
}

export function RevealItem({ as = 'div', className = '', children, ...props }) {
  const Tag = motion[as] || motion.div;
  return (
    <Tag className={className} variants={ITEM_VARIANTS} {...props}>
      {children}
    </Tag>
  );
}

/** Browser-window chrome around a product screenshot. */
export function BrowserFrame({ url = 'nexcrm.net', className = '', children }) {
  return (
    <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-primary-900/15 ${className}`}>
      <div aria-hidden="true" className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        <span className="ml-3 flex h-5 w-44 items-center rounded-md border border-slate-200 bg-white px-2 text-[10px] text-slate-400">{url}</span>
      </div>
      {children}
    </div>
  );
}

/** Phone bezel around a 390×844 capture (the notch covers the app's navy top bar). */
export function PhoneFrame({ className = '', children }) {
  return (
    <div className={`relative overflow-hidden rounded-[2rem] border-[6px] border-slate-900 bg-slate-900 shadow-2xl shadow-primary-900/30 ${className}`}>
      <div aria-hidden="true" className="absolute left-1/2 top-0 z-10 h-4 w-20 -translate-x-1/2 rounded-b-xl bg-slate-900" />
      {children}
    </div>
  );
}
