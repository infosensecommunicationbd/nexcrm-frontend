import { useMemo, useState } from 'react';
import ChartCard from './ChartCard';
import { colorAt, compactNumber } from './palette';

/**
 * Dependency-free SVG donut chart with an interactive legend. Each slice is an
 * arc; hovering a slice or legend row highlights it and shows its share in the
 * center. Falls back to a clean empty state.
 *
 *   data — [{ label, value, color? }]
 */
export default function DonutChart({
  title,
  subtitle,
  data = [],
  formatValue = (v) => compactNumber(v),
  emptyHint = 'No data',
  centerLabel = 'Total',
  headerRight,
  className = '',
  size = 168,
  onItemClick,
}) {
  const [active, setActive] = useState(null);

  const slices = useMemo(() => {
    const rows = (Array.isArray(data) ? data : [])
      .map((d, i) => ({ ...d, label: d.label, value: Number(d.value) || 0, color: d.color || colorAt(i) }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
    const total = rows.reduce((acc, d) => acc + d.value, 0);
    let cursor = -Math.PI / 2; // start at 12 o'clock
    const withArcs = rows.map((d) => {
      const frac = total > 0 ? d.value / total : 0;
      const start = cursor;
      const end = cursor + frac * Math.PI * 2;
      cursor = end;
      return { ...d, frac, start, end };
    });
    return { rows: withArcs, total };
  }, [data]);

  const isEmpty = slices.rows.length === 0;
  const R = size / 2;
  const stroke = size * 0.16;
  const radius = R - stroke / 2 - 1;

  const activeRow = active != null ? slices.rows[active] : null;
  const centerVal = activeRow ? formatValue(activeRow.value) : formatValue(slices.total);
  const centerCaption = activeRow ? `${Math.round(activeRow.frac * 100)}% · ${activeRow.label}` : centerLabel;

  return (
    <ChartCard title={title} subtitle={subtitle} headerRight={headerRight} empty={isEmpty} emptyHint={emptyHint} className={className}>
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
            <circle cx={R} cy={R} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
            {slices.rows.map((s, i) => (
              <path
                key={`${s.label}-${i}`}
                d={arcPath(R, R, radius, s.start, s.end)}
                fill="none"
                stroke={s.color}
                strokeWidth={stroke}
                strokeLinecap="butt"
                opacity={active != null && active !== i ? 0.35 : 1}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                style={{ transition: 'opacity 150ms' }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-lg font-bold text-slate-900">{centerVal}</span>
            <span className="px-2 text-[10px] uppercase tracking-wide text-slate-400">{centerCaption}</span>
          </div>
        </div>

        <ul className="w-full min-w-0 flex-1 space-y-1.5">
          {slices.rows.map((s, i) => (
            <li
              key={`${s.label}-${i}`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onClick={onItemClick ? () => onItemClick(s, i) : undefined}
              role={onItemClick ? 'button' : undefined}
              tabIndex={onItemClick ? 0 : undefined}
              onKeyDown={onItemClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onItemClick(s, i); } } : undefined}
              className={`flex items-center gap-2 rounded-md px-2 py-1 text-sm ${active === i ? 'bg-slate-50' : ''}${onItemClick ? ' cursor-pointer' : ''}`}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate capitalize text-slate-600">{String(s.label).replace(/_/g, ' ')}</span>
              <span className="shrink-0 font-semibold tabular-nums text-slate-900">{formatValue(s.value)}</span>
              <span className="w-10 shrink-0 text-right text-xs tabular-nums text-slate-400">{Math.round(s.frac * 100)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  );
}

/** SVG arc path for a stroked donut segment between two angles (radians). */
function arcPath(cx, cy, r, start, end) {
  const full = end - start >= Math.PI * 2 - 1e-6;
  const e = full ? end - 1e-3 : end;
  const x1 = cx + r * Math.cos(start);
  const y1 = cy + r * Math.sin(start);
  const x2 = cx + r * Math.cos(e);
  const y2 = cy + r * Math.sin(e);
  const largeArc = e - start > Math.PI ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
