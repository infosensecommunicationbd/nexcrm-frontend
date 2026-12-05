/**
 * DashboardMeetingsWidget — Meetings widget for the dashboard.
 *   Upcoming — next scheduled meetings
 *   Pinned   — recurring meeting links the user pinned (always one click away)
 *
 * Upcoming is sourced from the Google-Calendar-synced meetings (each carries its
 * Google Meet join link). Visibility is enforced server-side, so the user only
 * ever sees meetings they have access to. Pins persist per user.
 *
 * There is no per-meeting detail page, so clicking a row opens the meetings list
 * (navigating to a non-existent /meetings/:id would hit the router catch-all and
 * bounce the user to sign-in).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import meetingService from '../../services/meetingService';
import { formatDateIntl } from './dashboardFormat';
import LoadingState from '../../components/ui/LoadingState';
import Tooltip from '../../components/ui/Tooltip';

const MEETINGS_PATH = '/meetings';

function whenLabel(m) {
  if (!m.meeting_date) return null;
  return `${formatDateIntl(m.meeting_date)}${m.start_time ? ` · ${m.start_time}` : ''}`;
}

function MeetingRow({ m, navigate, isPinned, onTogglePin, fallback }) {
  const { t } = useTranslation('dashboard');
  return (
    <div className="flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50/80 transition-colors group">
      <button
        type="button"
        onClick={() => navigate(MEETINGS_PATH)}
        className="flex-1 min-w-0 text-left"
      >
        <p title={m.title} className="text-sm font-medium text-slate-900 truncate group-hover:text-primary-600 transition-colors">
          {m.title}
        </p>
        <p title={whenLabel(m) || m.location || fallback} className="text-xs text-slate-400 mt-0.5 truncate">
          {whenLabel(m) || m.location || fallback}
        </p>
      </button>

      {m.meeting_url && (
        <Tooltip title={t('meetings.joinMeeting')} description={t('meetings.joinDescription')}>
        <a
          href={m.meeting_url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-shrink-0 rounded-md px-2 py-1 text-xs font-medium text-primary-600 hover:bg-primary-50 hover:text-primary-700"
        >
          {t('meetings.join')}
        </a>
        </Tooltip>
      )}

      {m.meeting_url && onTogglePin && (
        <Tooltip
          title={isPinned ? t('meetings.unpinMeeting') : t('meetings.pinMeeting')}
          description={isPinned ? t('meetings.unpinDescription') : t('meetings.pinDescription')}
        >
        <button
          type="button"
          onClick={() => onTogglePin(m)}
          className="flex-shrink-0 text-base leading-none text-amber-400 hover:text-amber-500"
        >
          {isPinned ? '★' : '☆'}
        </button>
        </Tooltip>
      )}
    </div>
  );
}

// The header mirrors the dashboard's shared Panel (title + subtitle, px-5 py-3.5,
// a plain "View" link) so these cards line up with Upcoming Events in one row.
export function MeetingsSectionCard({ title, subtitle, which, items, loading, emptyText, navigate, isPinnedSet, onTogglePin, isPinnedSection, headerAction, titleClass = 'text-slate-900' }) {
  const { t } = useTranslation('dashboard');
  const { t: tc } = useTranslation('common');
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className={`text-sm font-semibold ${titleClass}`}>{title}</h3>
            {items.length > 0 && (
              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-50 text-primary-700 tabular-nums">
                {items.length}
              </span>
            )}
          </div>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {headerAction}
      </div>
      <div className="flex flex-1 flex-col divide-y divide-slate-50">
        {loading ? (
          <LoadingState message={tc('actions.loading')} className="flex-1 py-8" spinnerClassName="h-8 w-8" />
        ) : items.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="px-4 py-6 text-center text-xs text-slate-400">{emptyText}</p>
          </div>
        ) : (
          items.map((m) => (
            <MeetingRow
              key={`${which}-${m.id ?? m.title}`}
              m={m}
              navigate={navigate}
              isPinned={isPinnedSection ? true : isPinnedSet.has(m.id)}
              onTogglePin={onTogglePin}
              fallback={isPinnedSection ? t('meetings.recurringLink') : t('meetings.meetingFallback')}
            />
          ))
        )}
      </div>
    </div>
  );
}

/**
 * Shared meetings state — fetch upcoming + pinned once and expose pin/unpin.
 * Lets the dashboard render the Upcoming and Pinned cards in separate rows
 * from a single /meetings/widget request.
 */
export function useMeetingsWidget() {
  const [data, setData] = useState({ upcoming: [], pinned: [] });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await meetingService.widget();
      setData({
        upcoming: res.data?.upcoming || [],
        pinned: res.data?.pinned || [],
      });
    } catch {
      // Widget is non-critical to the dashboard — fail quietly.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const pinnedSet = useMemo(
    () => new Set((data.pinned || []).map((p) => p.id)),
    [data.pinned]
  );

  const togglePin = useCallback(async (m) => {
    const wasPinned = pinnedSet.has(m.id);
    try {
      const res = wasPinned ? await meetingService.unpin(m.id) : await meetingService.pin(m.id);
      setData((d) => ({ ...d, pinned: res.data || [] }));
    } catch {
      // Ignore — leave state unchanged on failure.
    }
  }, [pinnedSet]);

  return { upcoming: data.upcoming, pinned: data.pinned, loading, pinnedSet, togglePin };
}

export function ViewAllMeetingsButton() {
  const navigate = useNavigate();
  const { t: tc } = useTranslation('common');
  return (
    <button
      type="button"
      onClick={() => navigate(MEETINGS_PATH)}
      className="text-xs font-medium text-primary-600 hover:text-primary-700"
    >
      {tc('actions.view')}
    </button>
  );
}

export default function DashboardMeetingsWidget() {
  const navigate = useNavigate();
  const { t } = useTranslation('dashboard');
  const { upcoming, pinned, loading, pinnedSet, togglePin } = useMeetingsWidget();

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <MeetingsSectionCard
        title={t('meetings.upcomingShortTitle')} subtitle={t('meetings.nextScheduled')} which="upcoming" items={upcoming} loading={loading}
        emptyText={t('meetings.emptyUpcoming')} navigate={navigate}
        isPinnedSet={pinnedSet} onTogglePin={togglePin}
        headerAction={<ViewAllMeetingsButton />}
      />
      <MeetingsSectionCard
        title={t('meetings.pinnedTitle')} subtitle={t('meetings.pinnedSubtitle')} which="pinned" items={pinned} loading={loading}
        emptyText={t('meetings.emptyPinned')} navigate={navigate}
        isPinnedSet={pinnedSet} onTogglePin={togglePin} isPinnedSection
        headerAction={<ViewAllMeetingsButton />}
      />
    </div>
  );
}
