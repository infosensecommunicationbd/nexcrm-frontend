import { useTranslation } from 'react-i18next';
import { formatDistanceToNow } from '../../../utils/formatters';

function Panel({ title, subtitle, children }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
      </div>
      <div className="max-h-[420px] overflow-y-auto p-4">{children}</div>
    </div>
  );
}

function EmptyHint({ message }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
      <svg className="mb-2 h-6 w-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <p className="text-xs text-slate-400">{message}</p>
    </div>
  );
}

function TimelineEntry({ title, subtitle, when, icon, color }) {
  return (
    <div className="flex items-start gap-3 py-3">
      <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${color}`}>
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
        </svg>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-slate-900">{title}</p>
        {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
      </div>
      <span className="shrink-0 text-[11px] text-slate-400">{formatDistanceToNow(when)}</span>
    </div>
  );
}

export function ProjectActivityTimeline({ items = [] }) {
  const { t } = useTranslation('dashboard');
  return (
    <Panel title={t('timelines.projectActivityTitle')} subtitle={t('timelines.projectActivitySubtitle')}>
      {items.length === 0 ? (
        <EmptyHint message={t('timelines.noProjectActivity')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((a) => (
            <li key={a.id}>
              <TimelineEntry
                title={a.description || (a.project ? t('timelines.onProject', { type: a.type, project: a.project }) : t('timelines.onAProject', { type: a.type }))}
                subtitle={`${a.project ? `${a.project} · ` : ''}${a.causer || t('fallbacks.system')}`}
                when={a.created_at}
                icon="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                color="bg-violet-50 text-violet-600"
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const ACTION_ICONS = {
  created: {
    icon: 'M12 4v16m8-8H4',
    color: 'bg-emerald-50 text-emerald-600',
  },
  updated: {
    icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
    color: 'bg-primary-50 text-primary-600',
  },
  deleted: {
    icon: 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
    color: 'bg-rose-50 text-rose-600',
  },
  logged_in: {
    icon: 'M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1',
    color: 'bg-slate-100 text-slate-600',
  },
  timer_started: {
    icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'bg-teal-50 text-teal-600',
  },
  timer_stopped: {
    icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'bg-slate-100 text-slate-600',
  },
};

export function UserActivityTimeline({ items = [] }) {
  const { t } = useTranslation('dashboard');
  return (
    <Panel title={t('timelines.userActivityTitle')} subtitle={t('timelines.userActivitySubtitle')}>
      {items.length === 0 ? (
        <EmptyHint message={t('timelines.noActivity')} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((a) => {
            const meta = ACTION_ICONS[a.action] || ACTION_ICONS.updated;
            return (
              <li key={a.id}>
                <TimelineEntry
                  title={a.description || a.action}
                  subtitle={a.subject_type ? `${a.subject_type}${a.subject_id ? ` #${a.subject_id}` : ''}` : (a.user || '')}
                  when={a.created_at}
                  icon={meta.icon}
                  color={meta.color}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
