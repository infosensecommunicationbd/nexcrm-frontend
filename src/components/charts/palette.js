/**
 * Shared categorical palette + small number helpers for the dependency-free
 * SVG charts. Colors are chosen to stay distinct and to harmonise with the
 * brand primary (#1C2E4D) used by AdvancedDashboardChart.
 */
export const CHART_COLORS = [
  '#1C2E4D', // brand primary
  '#2563eb', // blue
  '#059669', // emerald
  '#f59e0b', // amber
  '#7c3aed', // violet
  '#db2777', // pink
  '#0891b2', // cyan
  '#65a30d', // lime
  '#dc2626', // red
  '#64748b', // slate
];

export const colorAt = (i) => CHART_COLORS[((i % CHART_COLORS.length) + CHART_COLORS.length) % CHART_COLORS.length];

/** Compact a number for axis ticks / dense labels: 1234 → "1.2k", 2_500_000 → "2.5M". */
export function compactNumber(value) {
  const n = Number(value) || 0;
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(1);
}

/** "Nice" upper bound for an axis so ticks land on readable numbers. */
export function niceCeil(value) {
  if (value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const fraction = value / 10 ** exponent;
  let niceFraction;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 2.5) niceFraction = 2.5;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;
  return niceFraction * 10 ** exponent;
}
