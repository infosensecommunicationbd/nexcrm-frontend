import { useMemo } from 'react';
import ChartCard from './ChartCard';
import { colorAt } from './palette';

/**
 * Conversion funnel — centered, tapering bars for an ordered set of stages,
 * each annotated with its count and the step-to-step conversion rate. Useful
 * for a lead/pipeline progression (new → contacted → qualified → won).
 *
 *   stages — [{ label, value, color? }]  (kept in the given order)
 */
export default function FunnelChart({
  title,
  subtitle,
  stages = [],
  formatValue = (v) => v,
  emptyHint = 'No data',
  headerRight,
  className = '',
  onItemClick,
}) {
  const rows = useMemo(
    () => (Array.isArray(stages) ? stages : []).map((s, i) => ({
      ...s,
      label: s.label,
      value: Number(s.value) || 0,
      color: s.color || colorAt(i),
    })),
    [stages],
  );

  const max = useMemo(() => Math.max(1, ...rows.map((r) => r.value)), [rows]);
  const isEmpty = rows.length === 0 || rows.every((r) => r.value === 0);

  return (
    <ChartCard title={title} subtitle={subtitle} headerRight={headerRight} empty={isEmpty} emptyHint={emptyHint} className={className}>
      <div className="space-y-1.5">
        {rows.map((r, i) => {
          const pct = Math.max((r.value / max) * 100, r.value > 0 ? 8 : 6);
          const prev = i > 0 ? rows[i - 1].value : null;
          const conv = prev && prev > 0 ? Math.round((r.value / prev) * 100) : null;
          return (
            <div key={`${r.label ?? 'stage'}-${i}`}>
              {i > 0 ? (
                <div className="flex items-center justify-center py-0.5">
                  <span className="text-[10px] font-medium text-slate-400">
                    {conv == null ? '—' : `${conv}%`}
                    <span className="ml-1 text-slate-300">▼</span>
                  </span>
                </div>
              ) : null}
              <div className="flex items-center gap-3">
                <span className="w-24 shrink-0 truncate text-right text-xs capitalize text-slate-500">
                  {String(r.label).replace(/_/g, ' ')}
                </span>
                <div className="flex flex-1 justify-center">
                  <div
                    role={onItemClick ? 'button' : undefined}
                    tabIndex={onItemClick ? 0 : undefined}
                    onClick={onItemClick ? () => onItemClick(r, i) : undefined}
                    onKeyDown={onItemClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onItemClick(r, i); } } : undefined}
                    className={`flex h-9 items-center justify-center rounded-md text-xs font-semibold text-white transition-all duration-500${onItemClick ? ' cursor-pointer hover:opacity-90 hover:ring-2 hover:ring-primary-200' : ''}`}
                    style={{ width: `${pct}%`, background: r.color, minWidth: 40 }}
                    title={`${r.label}: ${formatValue(r.value)}`}
                  >
                    {formatValue(r.value)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ChartCard>
  );
}
