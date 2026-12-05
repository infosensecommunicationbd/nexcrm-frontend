/**
 * CrmListCells — read-only cell renderers + summary helpers shared by the CRM list
 * pages (Contacts, Companies, Leads, Deals, Clients) for the server-aggregated
 * "decision" columns: money rollups, attention counts, the 0–100 engagement score,
 * and a company's local time.
 *
 * Every renderer treats a missing key (`undefined` / `null`) as "—" so a list never
 * crashes or shows a fabricated zero while the backend is still catching up.
 */
import i18n from '../../i18n';
import { formatCurrency } from '../../utils/formatters';

const EMPTY = <span className="text-slate-300">—</span>;

function toNumber(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

/** "3 deals" / "1 deal" for a count hint; undefined when the count is unknown. */
export function countLabel(count, singular, plural = `${singular}s`) {
  const n = toNumber(count);
  if (n === null) return undefined;
  return `${n.toLocaleString()} ${n === 1 ? singular : plural}`;
}

/** Metric-card money: "—" until the API supplies the key, else a formatted amount. */
export function summaryMoney(value) {
  const n = toNumber(value);
  return n === null ? '—' : formatCurrency(n);
}

/** Money rollup (open pipeline / won value) with an optional muted hint ("3 deals"). */
export function CurrencyCell({ value, hint }) {
  const amount = toNumber(value);
  if (amount === null) return EMPTY;
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap tabular-nums">
      <span className={amount === 0 ? 'text-slate-400' : 'text-slate-700'}>{formatCurrency(amount)}</span>
      {hint ? <span className="text-[11px] text-slate-400">{hint}</span> : null}
    </span>
  );
}

/**
 * Integer count. 0 renders muted; > 0 renders plain, or as a rose-tinted pill when
 * `tone="alert"` (counts that need attention, e.g. due tasks).
 */
export function CountCell({ value, tone = 'neutral' }) {
  const count = toNumber(value);
  if (count === null) return EMPTY;
  if (count <= 0) return <span className="text-slate-400 tabular-nums">0</span>;
  if (tone === 'alert') {
    return (
      <span className="inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-rose-50 px-1.5 py-0.5 text-xs font-semibold text-rose-700 tabular-nums">
        {count.toLocaleString()}
      </span>
    );
  }
  return <span className="text-slate-700 tabular-nums">{count.toLocaleString()}</span>;
}

/** 0–100 engagement score as a slim bar + number; "—" when the record is unscored. */
export function EngagementCell({ value }) {
  const score = toNumber(value);
  if (score === null) return EMPTY;
  const pct = Math.max(0, Math.min(100, Math.round(score)));
  return (
    <div className="flex items-center gap-2" title={i18n.t('records:engagement.scoreTitle', { score: pct })}>
      <div className="h-1.5 w-16 rounded-full bg-slate-100">
        <div className="h-1.5 rounded-full bg-primary-500" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-slate-600 tabular-nums">{pct}</span>
    </div>
  );
}

/** Wall-clock time right now in an IANA timezone ("09:41 AM"); null when unknown or invalid. */
export function localTimeIn(timeZone, at = new Date()) {
  if (!timeZone) return null;
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone, hour: '2-digit', minute: '2-digit' }).format(at);
  } catch {
    return null;
  }
}
