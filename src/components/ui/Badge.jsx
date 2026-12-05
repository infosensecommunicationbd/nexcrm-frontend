/* Badge — the shared status/label pill.
   - variant 'soft' (default): pale tint + ring — the quiet look used across lists.
   - variant 'strong': saturated tint (bg-100 / text-800 / ring-200) for cells where
     the colour must carry meaning at a glance (task status, priority pills).
   - dot: a leading colour swatch so status reads even for colour-blind users when
     paired with the label; strike: line-through label (cancelled / withdrawn). */

const colorMap = {
  blue: 'bg-primary-50 text-primary-700 ring-primary-100',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  red: 'bg-red-50 text-red-700 ring-red-100',
  yellow: 'bg-amber-50 text-amber-800 ring-amber-100',
  gray: 'bg-slate-100 text-slate-600 ring-slate-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-100',
  navy: 'bg-primary-600 text-white ring-primary-500',
  violet: 'bg-violet-50 text-violet-700 ring-violet-100',
};

const strongColorMap = {
  blue: 'bg-primary-100 text-primary-800 ring-primary-200',
  green: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
  red: 'bg-red-100 text-red-800 ring-red-200',
  yellow: 'bg-amber-100 text-amber-900 ring-amber-200',
  gray: 'bg-slate-200 text-slate-700 ring-slate-300',
  orange: 'bg-orange-100 text-orange-800 ring-orange-200',
  navy: 'bg-primary-700 text-white ring-primary-600',
  violet: 'bg-violet-100 text-violet-800 ring-violet-200',
};

export const BADGE_DOT_COLOR = {
  blue: 'bg-primary-500',
  green: 'bg-emerald-500',
  red: 'bg-red-500',
  yellow: 'bg-amber-500',
  gray: 'bg-slate-400',
  orange: 'bg-orange-500',
  navy: 'bg-primary-700',
  violet: 'bg-violet-500',
};

export default function Badge({ children, color = 'blue', variant = 'soft', dot = false, strike = false, className = '' }) {
  const palette = variant === 'strong' ? strongColorMap : colorMap;
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-xs font-semibold leading-4 ring-1 ring-inset md:text-[11px] ${palette[color] || palette.blue} ${strike ? 'line-through decoration-slate-500/70' : ''} ${className}`}
    >
      {dot ? <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${BADGE_DOT_COLOR[color] || BADGE_DOT_COLOR.gray}`} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
