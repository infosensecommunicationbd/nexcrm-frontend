import { useReducedMotion } from 'framer-motion';
import { LandingIcon } from './landingUi';
import { useLandingContent } from './landingContent';

function Pill({ module }) {
  return (
    <li className="flex shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm">
      <LandingIcon d={module.icon} className="h-4 w-4 text-primary-600" />
      {module.title}
    </li>
  );
}

/**
 * Ticker of the module names that drifts left continuously and pauses on
 * hover. The track holds two copies (the second hidden from assistive tech)
 * so the CSS `marquee` keyframe can loop seamlessly at −50%. Under "reduce
 * motion" the pills simply wrap into a static, centred row.
 */
export default function ModuleMarquee() {
  const { LANDING, MODULES } = useLandingContent();
  const reduce = useReducedMotion();

  if (reduce) {
    return (
      <section aria-label={LANDING.MARQUEE_LABEL} className="border-b border-slate-200 bg-slate-50 py-5">
        <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-2 px-4 sm:px-6">
          {MODULES.map((module) => <Pill key={module.title} module={module} />)}
        </ul>
      </section>
    );
  }

  return (
    <section aria-label={LANDING.MARQUEE_LABEL} className="group border-b border-slate-200 bg-slate-50 py-5">
      <div className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
        <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused]">
          <ul className="flex gap-3 pr-3">
            {MODULES.map((module) => <Pill key={module.title} module={module} />)}
          </ul>
          <ul className="flex gap-3 pr-3" aria-hidden="true">
            {MODULES.map((module) => <Pill key={module.title} module={module} />)}
          </ul>
        </div>
      </div>
    </section>
  );
}
