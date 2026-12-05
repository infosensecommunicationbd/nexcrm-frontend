import { useMemo, useState, useRef, useId } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Dependency-free SVG area chart with grid, axis labels, smooth curve,
 * gradient fill and a cursor-following tooltip. Accepts a normalized
 * `series` of { label, value } points — caller decides units/formatting.
 */
export default function AdvancedDashboardChart({
  title,
  subtitle,
  series = [],
  color = 'primary',
  formatValue = (v) => v,
  emptyHint,
  height = 240,
}) {
  const { t, i18n } = useTranslation('dashboard');
  const lng = i18n.language;
  const gradientId = useId();
  const svgRef = useRef(null);
  const [hoverIdx, setHoverIdx] = useState(null);

  const palette = {
    primary: { stroke: '#1C2E4D', fillStart: 'rgba(28, 46, 77, 0.28)', fillEnd: 'rgba(28, 46, 77, 0.01)', dot: '#1C2E4D' },
    emerald: { stroke: '#059669', fillStart: 'rgba(5, 150, 105, 0.28)', fillEnd: 'rgba(5, 150, 105, 0.01)', dot: '#059669' },
    violet:  { stroke: '#7c3aed', fillStart: 'rgba(124, 58, 237, 0.28)', fillEnd: 'rgba(124, 58, 237, 0.01)', dot: '#7c3aed' },
  };
  const tone = palette[color] || palette.primary;

  const WIDTH = 600;
  const PADDING_L = 44; // room for y-axis labels
  const PADDING_R = 16;
  const PADDING_T = 16;
  const PADDING_B = 28; // room for x-axis labels

  const { points, yTicks, xLabels, pathLine, pathArea, isEmpty, maxValue } = useMemo(() => {
    const pts = Array.isArray(series) ? series : [];
    if (pts.length === 0) {
      return { points: [], yTicks: [], xLabels: [], pathLine: '', pathArea: '', isEmpty: true, maxValue: 0 };
    }

    const rawMax = Math.max(0, ...pts.map((p) => Number(p.value) || 0));
    // Build a "nice" max by rounding up to a readable tick.
    const niceMax = niceCeil(rawMax || 1);
    const usableW = WIDTH - PADDING_L - PADDING_R;
    const usableH = height - PADDING_T - PADDING_B;
    const step = pts.length > 1 ? usableW / (pts.length - 1) : 0;

    const computed = pts.map((p, i) => {
      const x = PADDING_L + step * i;
      const val = Number(p.value) || 0;
      const y = PADDING_T + usableH - (niceMax > 0 ? (val / niceMax) * usableH : 0);
      return { x, y, value: val, label: p.label };
    });

    // Smooth line via monotone cubic-ish approximation (Catmull-Rom → bezier).
    const line = buildSmoothPath(computed);
    const area =
      `${line} L ${computed[computed.length - 1].x.toFixed(1)} ${(PADDING_T + usableH).toFixed(1)} ` +
      `L ${computed[0].x.toFixed(1)} ${(PADDING_T + usableH).toFixed(1)} Z`;

    // Y-axis ticks: 4 divisions → 5 grid lines
    const tickCount = 4;
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const v = (niceMax / tickCount) * (tickCount - i);
      const y = PADDING_T + (usableH / tickCount) * i;
      return { value: v, y };
    });

    // X-axis labels: show up to 6 labels evenly across the series.
    const maxLabels = 6;
    const labelStep = Math.max(1, Math.ceil(pts.length / maxLabels));
    const xs = computed
      .map((p, i) => ({ ...p, show: i % labelStep === 0 || i === computed.length - 1 }))
      .filter((p) => p.show);

    return {
      points: computed,
      yTicks: ticks,
      xLabels: xs,
      pathLine: line,
      pathArea: area,
      isEmpty: false,
      maxValue: niceMax,
    };
  }, [series, height]);

  const total = useMemo(
    () => (series || []).reduce((acc, p) => acc + (Number(p.value) || 0), 0),
    [series]
  );

  const delta = useMemo(() => {
    if (!points || points.length < 2) return null;
    const first = points[0].value;
    const last = points[points.length - 1].value;
    if (first === 0 && last === 0) return null;
    if (first === 0) return { pct: null, dir: 'up', label: t('chart.new') };
    const pct = ((last - first) / first) * 100;
    const pctText = new Intl.NumberFormat(lng, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Math.abs(pct));
    return { pct, dir: pct >= 0 ? 'up' : 'down', label: `${pct >= 0 ? '+' : '-'}${pctText}%` };
  }, [points, t, lng]);

  const handleMouseMove = (e) => {
    if (isEmpty || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const ratio = WIDTH / rect.width;
    const svgX = (e.clientX - rect.left) * ratio;
    // Find closest point by x
    let closest = 0;
    let closestDist = Infinity;
    for (let i = 0; i < points.length; i += 1) {
      const d = Math.abs(points[i].x - svgX);
      if (d < closestDist) {
        closestDist = d;
        closest = i;
      }
    }
    setHoverIdx(closest);
  };

  const hoverPoint = hoverIdx != null ? points[hoverIdx] : null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {!isEmpty ? (
          <div className="flex items-center gap-2">
            {delta ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${
                  delta.dir === 'up'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                  {delta.dir === 'up' ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  )}
                </svg>
                {delta.label}
              </span>
            ) : null}
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {t('chart.total', { value: formatValue(total) })}
            </span>
          </div>
        ) : null}
      </div>

      {isEmpty ? (
        <div className="flex h-[180px] flex-col items-center justify-center gap-2 text-slate-400">
          <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v18h18M7 14l4-4 4 4 5-5" />
          </svg>
          <p className="text-xs">{emptyHint ?? t('chart.notEnoughData')}</p>
        </div>
      ) : (
        <div className="relative">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WIDTH} ${height}`}
            className="h-auto w-full"
            preserveAspectRatio="none"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={tone.fillStart} />
                <stop offset="100%" stopColor={tone.fillEnd} />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines + y-axis value labels */}
            {yTicks.map((t, i) => (
              <g key={i}>
                <line
                  x1={PADDING_L}
                  x2={WIDTH - PADDING_R}
                  y1={t.y}
                  y2={t.y}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                  strokeDasharray={i === yTicks.length - 1 ? '0' : '3 3'}
                />
                <text
                  x={PADDING_L - 8}
                  y={t.y + 4}
                  fontSize="10"
                  fill="#94a3b8"
                  textAnchor="end"
                >
                  {compactValue(t.value, lng)}
                </text>
              </g>
            ))}

            {/* X-axis labels */}
            {xLabels.map((p, i) => (
              <text
                key={i}
                x={p.x}
                y={height - 8}
                fontSize="10"
                fill="#94a3b8"
                textAnchor="middle"
              >
                {formatDateLabel(p.label, lng)}
              </text>
            ))}

            {/* Area + line */}
            <path d={pathArea} fill={`url(#${gradientId})`} />
            <path
              d={pathLine}
              fill="none"
              stroke={tone.stroke}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Data point dots (only a few visible if many) */}
            {points.length <= 14 &&
              points.map((p, i) => (
                <circle
                  key={i}
                  cx={p.x}
                  cy={p.y}
                  r="3.5"
                  fill="#fff"
                  stroke={tone.dot}
                  strokeWidth="2"
                />
              ))}

            {/* Hover crosshair + highlighted point */}
            {hoverPoint ? (
              <g pointerEvents="none">
                <line
                  x1={hoverPoint.x}
                  x2={hoverPoint.x}
                  y1={PADDING_T}
                  y2={height - PADDING_B}
                  stroke={tone.stroke}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.5"
                />
                <circle cx={hoverPoint.x} cy={hoverPoint.y} r="6" fill={tone.dot} opacity="0.18" />
                <circle cx={hoverPoint.x} cy={hoverPoint.y} r="4.5" fill="#fff" stroke={tone.dot} strokeWidth="2.5" />
              </g>
            ) : null}
          </svg>

          {/* Cursor-following tooltip */}
          {hoverPoint ? (
            <div
              className="pointer-events-none absolute z-10 max-w-[140px] -translate-x-1/2 -translate-y-[calc(100%+10px)] break-words rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
              style={{
                left: `${(hoverPoint.x / WIDTH) * 100}%`,
                top: `${(hoverPoint.y / height) * 100}%`,
              }}
            >
              <div className="font-medium text-slate-500">{formatDateLabel(hoverPoint.label, lng, true)}</div>
              <div className="text-sm font-semibold text-slate-900">{formatValue(hoverPoint.value)}</div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

// ----- helpers -----

function niceCeil(value) {
  if (value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const fraction = value / Math.pow(10, exponent);
  let niceFraction;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 2.5) niceFraction = 2.5;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;
  return niceFraction * Math.pow(10, exponent);
}

function compactValue(value, lng) {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1_000) {
    return new Intl.NumberFormat(lng, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  }
  if (Number.isInteger(n)) return new Intl.NumberFormat(lng).format(n);
  return new Intl.NumberFormat(lng, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n);
}

function formatDateLabel(label, lng, full = false) {
  if (!label) return '';
  // If it looks like YYYY-MM-DD, format to "Apr 13" or "Apr 13, 2026"
  if (/^\d{4}-\d{2}-\d{2}/.test(label)) {
    const d = new Date(label);
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat(lng, full
        ? { year: 'numeric', month: 'short', day: 'numeric' }
        : { month: 'short', day: 'numeric' }).format(d);
    }
  }
  return String(label);
}

/**
 * Build a smooth path through points using Catmull-Rom → cubic Bezier.
 * Keeps the line visually "eased" between points without external deps.
 */
function buildSmoothPath(pts) {
  if (!pts || pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }
  const tension = 0.35;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}
