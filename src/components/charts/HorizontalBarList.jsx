import { useMemo } from 'react';
import ChartCard from './ChartCard';
import { colorAt } from './palette';

/**
 * Ranked horizontal bars — a label, a proportional bar, and a right-aligned
 * value. Optional `meta` renders a small secondary line under the label, and
 * rows are clickable via `onItemClick`. Replaces the plain key/value text rows
 * with something scannable.
 *
 *   data — [{ label, value, meta?, color?, id? }]
 */
export default function HorizontalBarList({
  title,
  subtitle,
  data = [],
  formatValue = (v) => v,
  emptyHint = 'No data',
  headerRight,
  onItemClick,
  maxRows,
  uniformColor,
  className = '',
}) {
  const rows = useMemo(() => {
    const list = (Array.isArray(data) ? data : []).map((d, i) => ({
      ...d,
      value: Number(d.value) || 0,
      color: uniformColor || d.color || colorAt(i),
    }));
    const sorted = list.sort((a, b) => b.value - a.value);
    return maxRows ? sorted.slice(0, maxRows) : sorted;
  }, [data, maxRows, uniformColor]);

  const max = useMemo(() => Math.max(1, ...rows.map((r) => r.value)), [rows]);
  const isEmpty = rows.length === 0 || rows.every((r) => r.value === 0);

  return (
    <ChartCard title={title} subtitle={subtitle} headerRight={headerRight} empty={isEmpty} emptyHint={emptyHint} className={className}>
      <ul className="space-y-2.5">
        {rows.map((r, i) => {
          const pct = Math.max((r.value / max) * 100, r.value > 0 ? 4 : 0);
          const Row = onItemClick ? 'button' : 'div';
          return (
            <Row
              key={r.id ?? `${r.label ?? 'row'}-${i}`}
              type={onItemClick ? 'button' : undefined}
              onClick={onItemClick ? () => onItemClick(r) : undefined}
              className={`block w-full text-left ${onItemClick ? 'group rounded-md p-1 -m-1 hover:bg-slate-50' : ''}`}
            >
              <div className="mb-1 flex items-baseline justify-between gap-3">
                <span className="min-w-0 flex-1 truncate text-sm capitalize text-slate-700">
                  {String(r.label).replace(/_/g, ' ')}
                  {r.meta ? <span className="ml-2 text-xs normal-case text-slate-400">{r.meta}</span> : null}
                </span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{formatValue(r.value)}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="h-2 rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: r.color }} />
              </div>
            </Row>
          );
        })}
      </ul>
    </ChartCard>
  );
}
