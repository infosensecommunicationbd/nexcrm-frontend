import { motion, useReducedMotion } from 'framer-motion';
import { BrowserFrame, EASE, LandingIcon } from './landingUi';
import { useLandingContent } from './landingContent';
import { SCREENSHOTS, SCREENSHOT_SIZE } from './landingAssets';

/**
 * Hero visual: the real dashboard (captured from a demo workspace) in a browser
 * frame that settles into place on load, with two floating capability cards
 * that drift gently. Under "reduce motion" the frame still fades up, without
 * the 3D tilt, and the cards hold still.
 */
export default function HeroPreview() {
  const { HERO_CARDS, LANDING } = useLandingContent();
  const reduce = useReducedMotion();
  const drift = (delay) => (reduce ? undefined : { y: [0, -8, 0], transition: { duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay } });

  return (
    <div className="relative mx-auto w-full max-w-2xl lg:mx-0 lg:max-w-none">
      <motion.div
        className="relative"
        style={{ transformPerspective: 1400 }}
        initial={reduce ? { opacity: 0, y: 24 } : { opacity: 0, y: 36, rotateX: 10 }}
        animate={reduce ? { opacity: 1, y: 0 } : { opacity: 1, y: 0, rotateX: 0 }}
        transition={{ duration: 0.9, ease: EASE, delay: 0.15 }}
      >
        <div aria-hidden="true" className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-tr from-primary-200/70 via-primary-100/40 to-transparent blur-2xl" />
        <BrowserFrame>
          <img
            src={SCREENSHOTS.dashboard}
            alt={LANDING.HERO_IMAGE_ALT}
            width={SCREENSHOT_SIZE.width}
            height={SCREENSHOT_SIZE.height}
            // Above the fold: ask the browser to fetch it first. Lowercase so React 18 passes it through.
            fetchpriority="high"
            decoding="async"
            className="block h-auto w-full"
          />
        </BrowserFrame>
      </motion.div>

      {HERO_CARDS.map((card, i) => (
        <motion.div
          key={card.title}
          aria-hidden="true"
          className={`absolute ${card.className}`}
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: 0.75 + i * 0.15 }}
        >
          <motion.div animate={drift(i * 1.4)} className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-lg">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
              <LandingIcon d={card.icon} className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-semibold text-slate-900">{card.title}</p>
              <p className="text-[11px] text-slate-500">{card.kind}</p>
            </div>
          </motion.div>
        </motion.div>
      ))}
    </div>
  );
}
