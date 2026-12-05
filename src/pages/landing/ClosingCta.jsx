import { useRef } from 'react';
import { motion } from 'framer-motion';
import { ROUTES } from '../../constants/routes';
import { LABELS } from '../../constants/labels';
import { Blob, BrowserFrame, CtaLink, Reveal, RevealGroup, RevealItem, useParallax } from './landingUi';
import { useLandingContent } from './landingContent';
import { SCREENSHOTS, screenshotSize } from './landingAssets';

// Where each fanned screenshot sits in the collage box (back → front).
const COLLAGE = [
  { className: 'left-0 top-0 w-[62%]', rotate: -5, depth: 'back' },
  { className: 'right-0 top-[22%] w-[62%]', rotate: 4, depth: 'front' },
  { className: 'left-[12%] top-[46%] w-[62%]', rotate: -2, depth: 'back' },
];

/**
 * Closing call to action on the navy band, with three real screens fanned
 * beside it. The stack parts slightly as it scrolls (two parallax depths).
 */
export default function ClosingCta() {
  const { CTA_SHOTS, LANDING } = useLandingContent();
  const ref = useRef(null);
  const back = useParallax(ref, 26);
  const front = useParallax(ref, -18);

  return (
    <section ref={ref} className="relative overflow-hidden bg-primary-600">
      <Blob className="-left-20 -top-24 h-72 w-72 bg-primary-400/30" dx={24} dy={18} duration={16} />
      <Blob className="-bottom-24 -right-16 h-80 w-80 bg-primary-800/60" dx={-28} dy={-16} duration={20} />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:py-24">
        <Reveal className="text-center lg:text-left">
          <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">{LANDING.CTA_TITLE}</h2>
          <p className="mt-4 text-base text-primary-100">{LANDING.CTA_SUBTITLE}</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
            <CtaLink to={ROUTES.SIGN_UP} size="lg" variant="secondary">{LANDING.HERO_PRIMARY}</CtaLink>
            <CtaLink to={ROUTES.PUBLIC_SUPPORT} size="lg" variant="outlineLight">{LABELS.CONTACT_SUPPORT}</CtaLink>
          </div>
        </Reveal>

        <RevealGroup aria-hidden="true" className="relative mx-auto h-72 w-full max-w-md sm:h-96 lg:h-[31rem] lg:max-w-none">
          {CTA_SHOTS.map((shot, i) => {
            const spot = COLLAGE[i];
            const size = screenshotSize(shot.image);
            return (
              <RevealItem key={shot.image} className={`absolute ${spot.className}`}>
                <motion.div style={{ y: spot.depth === 'back' ? back : front, rotate: spot.rotate }}>
                  <BrowserFrame className="shadow-2xl shadow-black/40">
                    <img src={SCREENSHOTS[shot.image]} alt="" width={size.width} height={size.height} loading="lazy" decoding="async" className="block h-auto w-full" />
                  </BrowserFrame>
                </motion.div>
              </RevealItem>
            );
          })}
        </RevealGroup>
      </div>
    </section>
  );
}
