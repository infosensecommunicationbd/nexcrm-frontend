import { useMemo, useRef, useState } from 'react';
import ChartCard from './ChartCard';
import { colorAt, compactNumber, niceCeil } from './palette';

/**
 * Dependency-free SVG vertical bar chart. Handles a single series or several
 * grouped series per category, with a y-axis, value-rounded grid, x labels and
 * a cursor tooltip.
 *
 *   data   — [{ label, <key>: number, ... }]
 *   series — [{ key, label, color? }]  (defaults to a single 'value' series)
 */
export default function BarChart({
  title,
  subtitle,
  data = [],
  series,
  formatValue = (v) => compactNumber(v),
  emptyHint = 'Not enough data',
  height = 240,
  headerRight,
  className = '',
}) {
  const wrapRef = useRef(null);
  const [hover, setHover] = useState(null); // { gi }

  const resolvedSeries = useMemo(
    () => (series && series.length ? series : [{ key: 'value', label: title || 'Value' }]),
    [series, title],
  );

  const rows = Array.isArray(data) ? data : [];
  const isEmpty = rows.length === 0 || !rows.some((r) => resolvedSeries.some((s) => (Number(r[s.key]) || 0) > 0));

  const WIDTH = 600;
  const PADDING_L = 44;
  const PADDING_R = 12;
  const PADDING_T = 12;
  const PADDING_B = 30;

  const geom = useMemo(() => {
    if (isEmpty) return null;
    const usableW = WIDTH - PADDING_L - PADDING_R;
    const usableH = height - PADDING_T - PADDING_B;
    const rawMax = Math.max(0, ...rows.flatMap((r) => resolvedSeries.map((s) => Number(r[s.key]) || 0)));
    const niceMax = niceCeil(rawMax || 1);

    const groupW = usableW / rows.length;
    const innerPad = groupW * 0.18;
    const barAreaW = groupW - innerPad * 2;
    const barW = barAreaW / resolvedSeries.length;

    const groups = rows.map((r, gi) => {
      const gx = PADDING_L + groupW * gi;
      const bars = resolvedSeries.map((s, si) => {
        const val = Number(r[s.key]) || 0;
        const h = niceMax > 0 ? (val / niceMax) * usableH : 0;
        return {
          key: s.key,
          label: s.label,
          color: s.color || colorAt(si),
          value: val,
          x: gx + innerPad + barW * si,
          y: PADDING_T + usableH - h,
          w: Math.max(barW - 3, 2),
          h: Math.max(h, val > 0 ? 2 : 0),
        };
      });
      return { gi, label: r.label, cx: gx + groupW / 2, bars };
    });

    const tickCount = 4;
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => ({
      value: (niceMax / tickCount) * (tickCount - i),
      y: PADDING_T + (usableH / tickCount) * i,
    }));

    const maxLabels = 8;
    const labelStep = Math.max(1, Math.ceil(rows.length / maxLabels));
    return { groups, ticks, baseline: PADDING_T + usableH, labelStep };
  }, [rows, resolvedSeries, isEmpty, height]);

  const hoverGroup = hover && geom ? geom.groups[hover.gi] : null;
  const showLegend = resolvedSeries.length > 1;

  const legend = showLegend ? (
    <div className="flex flex-wrap items-center gap-3">
      {resolvedSeries.map((s, si) => (
        <span key={s.key} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color || colorAt(si) }} />
          {s.label}
        </span>
      ))}
    </div>
  ) : null;

  // Render the empty state before building the SVG subtree — `geom` is null when
  // there's no (or all-zero) data, and the JSX children below dereference it eagerly.
  if (isEmpty || !geom) {
    return (
      <ChartCard title={title} subtitle={subtitle} headerRight={headerRight} empty emptyHint={emptyHint} className={className} />
    );
  }

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      headerRight={headerRight || legend}
      empty={isEmpty}
      emptyHint={emptyHint}
      className={className}
    >
      <div ref={wrapRef} className="relative">
        <svg viewBox={`0 0 ${WIDTH} ${height}`} className="h-auto w-full" preserveAspectRatio="none">
          {/* grid + y labels */}
          {geom.ticks.map((t, i) => (
            <g key={i}>
              <line
                x1={PADDING_L}
                x2={WIDTH - PADDING_R}
                y1={t.y}
                y2={t.y}
                stroke="#e2e8f0"
                strokeWidth="1"
                strokeDasharray={i === geom.ticks.length - 1 ? '0' : '3 3'}
              />
              <text x={PADDING_L - 8} y={t.y + 4} fontSize="10" fill="#94a3b8" textAnchor="end">
                {compactNumber(t.value)}
              </text>
            </g>
          ))}

          {/* bars */}
          {geom.groups.map((g) => (
            <g
              key={g.gi}
              onMouseEnter={() => setHover({ gi: g.gi })}
              onMouseLeave={() => setHover(null)}
            >
              {/* hover hit-area */}
              <rect
                x={g.bars[0]?.x ?? g.cx}
                y={PADDING_T}
                width={Math.max((g.bars[g.bars.length - 1]?.x ?? g.cx) + (g.bars[g.bars.length - 1]?.w ?? 0) - (g.bars[0]?.x ?? g.cx), 6)}
                height={height - PADDING_T - PADDING_B}
                fill={hover?.gi === g.gi ? '#f8fafc' : 'transparent'}
              />
              {g.bars.map((b) => (
                <rect
                  key={b.key}
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  rx="2.5"
                  fill={b.color}
                  opacity={hover && hover.gi !== g.gi ? 0.55 : 1}
                />
              ))}
              {g.gi % geom.labelStep === 0 || g.gi === geom.groups.length - 1 ? (
                <text x={g.cx} y={height - 10} fontSize="10" fill="#94a3b8" textAnchor="middle">
                  {shortLabel(g.label)}
                </text>
              ) : null}
            </g>
          ))}
        </svg>

        {hoverGroup ? (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={{ left: `${(hoverGroup.cx / WIDTH) * 100}%`, top: 0 }}
          >
            <div className="mb-1 font-medium text-slate-500">{hoverGroup.label}</div>
            {hoverGroup.bars.map((b) => (
              <div key={b.key} className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-sm" style={{ background: b.color }} />
                <span className="text-slate-600">{b.label}</span>
                <span className="ml-auto font-semibold text-slate-900">{formatValue(b.value)}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </ChartCard>
  );
}

function shortLabel(label) {
  const s = String(label ?? '');
  // "Apr 2026" → "Apr"
  const m = s.match(/^([A-Za-z]{3})\s+\d{4}$/);
  if (m) return m[1];
  return s.length > 8 ? `${s.slice(0, 7)}…` : s;
}
