// Shared priority indicator, used everywhere priority is displayed (lists, board
// cards, the hierarchical List view). Covers every entity's priority keys — task
// (high/medium/low/none + legacy urgent), project (low/medium/high/urgent), deal
// (low/medium/high/urgent/critical).
//   red ▲     high / urgent / critical
//   amber ●   medium
//   emerald ▼ low
//   "—"       none / empty
// variant 'pill' (default) renders a saturated colour pill so the priority reads
// at a glance in a dense table; variant 'text' is the quieter icon + grey label.
import { useTranslation } from 'react-i18next';

const PRIORITY_CFG = {
  critical: { dir: 'up', text: 'text-red-600', pill: 'bg-red-100 text-red-800 ring-red-200', labelKey: 'CRITICAL' },
  urgent: { dir: 'up', text: 'text-red-600', pill: 'bg-red-100 text-red-800 ring-red-200', labelKey: 'URGENT' },
  high: { dir: 'up', text: 'text-red-500', pill: 'bg-red-100 text-red-800 ring-red-200', labelKey: 'HIGH' },
  medium: { dir: 'dot', text: 'text-amber-500', dot: 'bg-amber-500', pill: 'bg-amber-100 text-amber-900 ring-amber-200', labelKey: 'MEDIUM' },
  low: { dir: 'down', text: 'text-emerald-500', pill: 'bg-emerald-100 text-emerald-800 ring-emerald-200', labelKey: 'LOW' },
};

function Glyph({ cfg, className = 'h-3.5 w-3.5' }) {
  if (cfg.dir === 'dot') {
    return <span className={`h-2 w-2 shrink-0 rounded-full ${cfg.dot}`} aria-hidden="true" />;
  }
  return (
    <svg className={`${className} shrink-0 ${cfg.text}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={cfg.dir === 'up' ? 'M12 19V6M6 12l6-6 6 6' : 'M12 5v13M6 12l6 6 6-6'} />
    </svg>
  );
}

export default function PriorityIndicator({ priority, showLabel = true, variant = 'pill', className = '' }) {
  const { t } = useTranslation('labels');
  const key = priority && priority !== 'none' ? priority : null;
  const cfg = key ? PRIORITY_CFG[key] : null;
  if (!cfg) return <span className={`text-sm text-slate-300 ${className}`}>—</span>;

  if (variant === 'pill' && showLabel) {
    return (
      <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold leading-4 ring-1 ring-inset md:text-[11px] ${cfg.pill} ${className}`}>
        <Glyph cfg={cfg} className="h-3 w-3" />
        {t(cfg.labelKey)}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-sm text-slate-600 ${className}`}>
      <Glyph cfg={cfg} />
      {showLabel ? t(cfg.labelKey) : null}
    </span>
  );
}

// Map plain {value,label} option objects to options that carry a priority icon,
// for use in the inline-edit dropdown (CellEditor renders option.icon if present).
export function withPriorityIcons(options = []) {
  return options.map((o) => (
    o.value
      ? { ...o, icon: <PriorityIndicator priority={o.value} showLabel={false} variant="text" /> }
      : o
  ));
}
