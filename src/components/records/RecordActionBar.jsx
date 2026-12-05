import { useTranslation } from 'react-i18next';
import CircleActionButton from './CircleActionButton';

// The canonical record-header icon set, copied verbatim from the original
// ContactDetails header so every page renders an identical action cluster.
const ICONS = {
  note: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
  email: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  call: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.95.68l1.5 4.49a1 1 0 01-.5 1.21l-2.26 1.13a11 11 0 005.52 5.52l1.13-2.26a1 1 0 011.21-.5l4.49 1.5a1 1 0 01.68.95V19a2 2 0 01-2 2h-1C9.72 21 3 14.28 3 6V5z',
  task: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  followUp: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  meet: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
};

const Icon = ({ d }) => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

/**
 * Consistent record-header action bar. Renders a fixed, ordered cluster of round
 * actions — Note, Email, Call, Task, Follow-up, Meet — from the handlers passed
 * in (an action is omitted when its handler is absent), then any record-specific
 * `extras`, then the `summarize` slot (the <SummarizeButton/>).
 *
 * Props:
 *  - onNote, onEmail, onCall, onTask, onFollowUp, onMeet  handlers (omit to hide)
 *  - emailDisabled, emailTitle, callDisabled, callTitle    per-action state
 *  - extras       ReactNode rendered after the icon set (Convert / View Deal / etc.)
 *  - summarize    ReactNode (the <SummarizeButton entity id />)
 */
export default function RecordActionBar({
  onNote,
  onEmail,
  onCall,
  onTask,
  onFollowUp,
  onMeet,
  emailDisabled = false,
  emailTitle,
  callDisabled = false,
  callTitle,
  extras,
  summarize,
}) {
  const { t } = useTranslation('records');
  return (
    <>
      {onNote && (
        <CircleActionButton label={t('detail.note')} onClick={onNote} icon={<Icon d={ICONS.note} />} />
      )}
      {onEmail && (
        <CircleActionButton label={t('detail.email')} disabled={emailDisabled} title={emailTitle || t('detail.sendEmail')} onClick={onEmail} icon={<Icon d={ICONS.email} />} />
      )}
      {onCall && (
        <CircleActionButton label={t('detail.call')} disabled={callDisabled} title={callTitle || t('detail.logCall')} onClick={onCall} icon={<Icon d={ICONS.call} />} />
      )}
      {onTask && (
        <CircleActionButton label={t('detail.task')} title={t('detail.addTask')} onClick={onTask} icon={<Icon d={ICONS.task} />} />
      )}
      {onFollowUp && (
        <CircleActionButton label={t('detail.followUp')} title={t('detail.addFollowUp')} onClick={onFollowUp} icon={<Icon d={ICONS.followUp} />} />
      )}
      {onMeet && (
        <CircleActionButton label={t('detail.meet')} title={t('detail.scheduleMeeting')} onClick={onMeet} icon={<Icon d={ICONS.meet} />} />
      )}
      {extras}
      {summarize}
    </>
  );
}
