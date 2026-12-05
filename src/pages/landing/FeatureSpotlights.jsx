import { useRef } from 'react';
import { motion } from 'framer-motion';
import { BrowserFrame, LandingIcon, Reveal, SectionHeading, useParallax } from './landingUi';
import { useLandingContent } from './landingContent';
import { SCREENSHOTS, screenshotSize } from './landingAssets';

const CHECK = 'M4.5 12.75l6 6 9-13.5';

/** One image + copy row. Rows alternate sides; the screenshot drifts a little
 *  against the scroll (parallax) and slides in from its own side. */
function SpotlightRow({ item, flip }) {
  const ref = useRef(null);
  const y = useParallax(ref, 28);
  const size = screenshotSize(item.image);

  return (
    <div ref={ref} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
      <Reveal x={flip ? 48 : -48} y={0} className={flip ? 'lg:order-2' : ''}>
        <motion.div style={{ y }} className="relative">
          <div
            aria-hidden="true"
            className={`absolute -inset-3 -z-10 rounded-[1.75rem] bg-gradient-to-br blur-xl ${flip ? 'from-primary-100/90 to-transparent' : 'from-transparent to-primary-100/90'}`}
          />
          <BrowserFrame>
            <img
              src={SCREENSHOTS[item.image]}
              alt={item.alt}
              width={size.width}
              height={size.height}
              loading="lazy"
              decoding="async"
              className="block h-auto w-full"
            />
          </BrowserFrame>
        </motion.div>
      </Reveal>

      <Reveal delay={0.1} className={flip ? 'lg:order-1' : ''}>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary-500">{item.label}</p>
        <h3 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{item.title}</h3>
        <p className="mt-4 text-base leading-relaxed text-slate-600">{item.description}</p>
        <ul className="mt-6 space-y-3">
          {item.points.map((point) => (
            <li key={point} className="flex items-start gap-3 text-sm text-slate-700">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
                <LandingIcon d={CHECK} className="h-3 w-3" />
              </span>
              {point}
            </li>
          ))}
        </ul>
      </Reveal>
    </div>
  );
}

/** "A closer look": alternating screenshot + copy rows for screens the product tour doesn't cover. */
export default function FeatureSpotlights() {
  const { LANDING, SPOTLIGHTS } = useLandingContent();
  return (
    <section aria-labelledby="spotlights-title" className="bg-white py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          id="spotlights-title"
          eyebrow={LANDING.SPOTLIGHT_EYEBROW}
          title={LANDING.SPOTLIGHT_TITLE}
          subtitle={LANDING.SPOTLIGHT_SUBTITLE}
        />
        <div className="mt-16 space-y-20 lg:space-y-28">
          {SPOTLIGHTS.map((item, i) => (
            <SpotlightRow key={item.key} item={item} flip={i % 2 === 1} />
          ))}
        </div>
      </div>
    </section>
  );
}
