import { useAssistant } from '../../contexts/AssistantContext';
import CircleActionButton from '../records/CircleActionButton';
import Tooltip from '../ui/Tooltip';
import { useTranslation } from 'react-i18next';

/**
 * Record-header action that opens the AI assistant pre-seeded with a summary
 * of the given entity.
 *
 *  - default (`circle`): icon above label — matches RecordActionBar cluster
 *  - `inline`: one-line pill (icon + "Summarize") for denser headers (projects)
 *
 * `entity` is one of: contact|company|deal|lead|project|ticket|…
 */
export default function SummarizeButton({ entity, id, variant = 'circle' }) {
  const { t } = useTranslation('ai');
  const { summarizeAndOpen } = useAssistant();

  if (!entity || !id) return null;

  const icon = (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
    </svg>
  );

  if (variant === 'inline') {
    return (
      <Tooltip title={t('summarize.withAi')}>
        <button
          type="button"
          onClick={() => summarizeAndOpen(entity, id)}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 shadow-sm transition-colors hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700"
        >
          {icon}
          {t('summarize.button')}
        </button>
      </Tooltip>
    );
  }

  return (
    <CircleActionButton
      label={t('summarize.button')}
      title={t('summarize.withAi')}
      onClick={() => summarizeAndOpen(entity, id)}
      icon={
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
        </svg>
      }
    />
  );
}
