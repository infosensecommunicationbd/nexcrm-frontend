import { motion } from 'framer-motion';
import { EASE, RevealGroup, RevealItem, SectionHeading } from './landingUi';
import { useLandingContent } from './landingContent';
import { SCREENSHOTS, screenshotSize } from './landingAssets';

/**
 * "How it works": three numbered cards, each with the real screen behind the
 * step (sign-up form, import dialog, invite step), zoomed onto the form via
 * the step's `focus`. The connector between the numbers draws itself as the
 * row scrolls in.
 */
export default function StepsSection() {
  const { LANDING, STEPS } = useLandingContent();
  return (
    <section id="how-it-works" aria-labelledby="steps-title" className="scroll-mt-20 py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="steps-title" eyebrow={LANDING.STEPS_EYEBROW} title={LANDING.STEPS_TITLE} />
        <div className="relative mt-14">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-[14%] top-[2.6rem] hidden h-0.5 w-[72%] text-primary-200 md:block"
            viewBox="0 0 100 2"
            preserveAspectRatio="none"
          >
            <motion.line
              x1="0"
              y1="1"
              x2="100"
              y2="1"
              stroke="currentColor"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true, margin: '-60px 0px' }}
              transition={{ duration: 1.2, ease: EASE, delay: 0.35 }}
            />
          </svg>
          <RevealGroup as="ol" className="relative grid gap-6 md:grid-cols-3">
            {STEPS.map((step, i) => {
              const size = screenshotSize(step.image);
              return (
                <RevealItem as="li" key={step.title} className="relative flex flex-col rounded-2xl border border-slate-200 bg-white p-6">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-600 text-sm font-bold text-white ring-4 ring-white">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.description}</p>
                  <div className="mt-5 aspect-[16/10] overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    <img
                      src={SCREENSHOTS[step.image]}
                      alt={step.alt}
                      width={size.width}
                      height={size.height}
                      loading="lazy"
                      decoding="async"
                      className="block h-full w-full object-cover"
                      style={{ transform: `scale(${step.focus.scale})`, transformOrigin: step.focus.origin }}
                    />
                  </div>
                </RevealItem>
              );
            })}
          </RevealGroup>
        </div>
      </div>
    </section>
  );
}
