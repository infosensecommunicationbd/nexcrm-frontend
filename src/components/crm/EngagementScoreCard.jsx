import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { engagementTone } from './engagement';

/**
 * Ring gauge for the server-computed engagement score, shared by the Contact and
 * Company detail pages so both read identically.
 *
 * Props:
 *  - score            number|null — null renders an honest "not scored yet" state (no made-up number)
 *  - rows             [{ key?, label, pts }] — per-signal point contributions (see engagement.js)
 *  - doNotContact     bool — shows the "halved" footnote under the breakdown
 *  - description      string — caption (defaults to what the score is based on)
 *  - inlineBreakdown  bool — wide panel: ring on the left, rows beside it (no toggle)
 *  - className        extra classes for the outer cell (e.g. `sm:col-span-2`)
 */
export default function EngagementScoreCard({ score, rows = [], doNotContact = false, description, inlineBreakdown = false, className = '' }) {
  const { t } = useTranslation('records');
  const [open, setOpen] = useState(false);
  const hasScore = score != null && Number.isFinite(Number(score));
  const safe = hasScore ? Math.max(0, Math.min(100, Math.round(Number(score)))) : 0;
  const tone = engagementTone(safe);
  const circumference = 2 * Math.PI * 45;
  const dashOffset = circumference - (safe / 100) * circumference;
  const list = Array.isArray(rows) ? rows : [];
  const caption = description || t('engagement.caption');

  const ring = (
    <div className="relative flex items-center justify-center">
      <svg viewBox="0 0 100 100" className={`${inlineBreakdown ? 'h-24 w-24' : 'h-32 w-32'} -rotate-90`}>
        <circle cx="50" cy="50" r="45" fill="none" stroke="#e2e8f0" strokeWidth="8" />
        {hasScore && (
          <circle cx="50" cy="50" r="45" fill="none" stroke={tone.stroke} strokeWidth="8"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round" />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className={`${inlineBreakdown ? 'text-2xl' : 'text-3xl'} font-bold ${hasScore ? tone.text : 'text-slate-400'}`}>{hasScore ? safe : '—'}</p>
        <p className="text-[10px] uppercase tracking-wide text-slate-400">{t('engagement.of100')}</p>
      </div>
    </div>
  );

  const breakdown = (
    <ul className="space-y-1.5 text-xs">
      {list.length === 0 ? (
        <li className="text-slate-500">{t('engagement.noEngagement')}</li>
      ) : (
        list.map((r) => (
          <li key={r.key || r.label} className="flex justify-between gap-3">
            <span className="text-slate-500">{r.label}</span>
            <span className="font-medium text-slate-700">{r.pts}</span>
          </li>
        ))
      )}
      <li className="mt-1.5 flex justify-between gap-3 border-t border-slate-100 pt-1.5">
        <span className="font-semibold text-slate-700">{t('engagement.overall')}</span>
        <span className="font-bold text-slate-800">{hasScore ? safe : '—'}</span>
      </li>
    </ul>
  );
  const footnote = doNotContact ? <p className="mt-2 text-[10px] text-slate-400">{t('engagement.doNotContactNote')}</p> : null;

  if (inlineBreakdown) {
    return (
      <div className={`rounded-lg border border-slate-200 p-4 ${className}`}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-800">{t('engagement.title')}</p>
          {hasScore && <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone.pill}`}>{tone.label}</span>}
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="shrink-0">{ring}</div>
          <div className="min-w-0 flex-1">
            {hasScore ? (
              <>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">{t('engagement.breakdown')}</p>
                {breakdown}
                {footnote}
              </>
            ) : (
              <p className="text-sm text-slate-500">{t('engagement.notScored')}</p>
            )}
            <p className="mt-2 text-xs text-slate-500">{caption}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-lg border border-slate-200 p-4 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-800">{t('engagement.title')}</p>
        {hasScore && (
          <span className="relative inline-flex">
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-xs font-medium text-primary-600 hover:underline">
              {open ? 'Hide Breakdown' : 'Breakdown'}
            </button>
            {open && (
              <div onMouseLeave={() => setOpen(false)} className="absolute right-0 top-full z-30 mt-1 w-64 max-w-[calc(100vw-1rem)] rounded-lg border border-slate-200 bg-white p-3 text-left shadow-lg">
                <p className="mb-2 text-xs font-semibold text-slate-700">{t('engagement.breakdown')}</p>
                {breakdown}
                {footnote}
              </div>
            )}
          </span>
        )}
      </div>
      {ring}
      <p className="mt-2 text-center text-xs text-slate-500">{hasScore ? caption : t('engagement.notScored')}</p>
    </div>
  );
}
