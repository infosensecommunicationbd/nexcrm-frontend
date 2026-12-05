import { useRef } from 'react';
import { motion } from 'framer-motion';
import { ROUTES } from '../../constants/routes';
import { Blob, CtaLink, LandingIcon, PhoneFrame, Reveal, RevealGroup, RevealItem, useParallax } from './landingUi';
import { useLandingContent } from './landingContent';
import { PHONE_SIZE, SCREENSHOTS } from './landingAssets';

const CHECK = 'M4.5 12.75l6 6 9-13.5';

/**
 * "Works on every screen": three phone-width captures of the real app. The
 * middle phone sits higher and drifts the opposite way to the outer two as
 * the section scrolls by, for a little depth.
 */
export default function MobileShowcase() {
  const { LANDING, MOBILE_POINTS, PHONES } = useLandingContent();
  const ref = useRef(null);
  const outer = useParallax(ref, 16);
  const middle = useParallax(ref, -22);

  return (
    <section ref={ref} aria-labelledby="mobile-title" className="relative overflow-hidden bg-slate-50 py-20">
      <Blob className="-left-32 top-10 h-80 w-80 bg-primary-100/70" dx={28} dy={-18} duration={20} />
      <Blob className="-bottom-24 right-0 h-72 w-72 bg-primary-50" dx={-24} dy={16} duration={24} />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-8">
        <Reveal className="text-center lg:text-left">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary-500">{LANDING.MOBILE_EYEBROW}</p>
          <h2 id="mobile-title" className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{LANDING.MOBILE_TITLE}</h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">{LANDING.MOBILE_SUBTITLE}</p>
          <ul className="mx-auto mt-6 max-w-md space-y-3 text-left lg:mx-0">
            {MOBILE_POINTS.map((point) => (
              <li key={point} className="flex items-start gap-3 text-sm text-slate-700">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-600 text-white">
                  <LandingIcon d={CHECK} className="h-3 w-3" />
                </span>
                {point}
              </li>
            ))}
          </ul>
          <CtaLink to={ROUTES.SIGN_UP} className="mt-8">{LANDING.HERO_PRIMARY}</CtaLink>
        </Reveal>

        <RevealGroup className="flex items-end justify-center gap-3 sm:gap-5 lg:gap-6">
          {PHONES.map((phone, i) => {
            const isMiddle = i === 1;
            return (
              <RevealItem key={phone.image} className={isMiddle ? 'z-10 mb-8 w-32 sm:w-48 lg:w-52' : 'w-24 sm:w-40 lg:w-44'}>
                <motion.div style={{ y: isMiddle ? middle : outer }}>
                  <PhoneFrame>
                    <img
                      src={SCREENSHOTS[phone.image]}
                      alt={phone.alt}
                      width={PHONE_SIZE.width}
                      height={PHONE_SIZE.height}
                      loading="lazy"
                      decoding="async"
                      className="block h-auto w-full"
                    />
                  </PhoneFrame>
                </motion.div>
              </RevealItem>
            );
          })}
        </RevealGroup>
      </div>
    </section>
  );
}
