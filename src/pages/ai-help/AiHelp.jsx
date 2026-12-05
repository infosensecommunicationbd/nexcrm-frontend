import { Card, Button, PageHeader } from '../../components';
import { useTranslation } from 'react-i18next';
import { useAssistant } from '../../contexts/AssistantContext';

const aiTools = [
  {
    titleKey: 'help.tools.0.title',
    descriptionKey: 'help.tools.0.description',
    icon: (
      <svg className="w-8 h-8 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
      </svg>
    ),
  },
  {
    titleKey: 'help.tools.1.title',
    descriptionKey: 'help.tools.1.description',
    icon: (
      <svg className="w-8 h-8 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 0 0 6 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0 1 18 16.5h-2.25m-7.5 0h7.5m-7.5 0-1 3m8.5-3 1 3m0 0 .5 1.5m-.5-1.5h-9.5m0 0-.5 1.5M9 11.25v1.5M12 9v3.75m3-6v6" />
      </svg>
    ),
  },
  {
    titleKey: 'help.tools.2.title',
    descriptionKey: 'help.tools.2.description',
    icon: (
      <svg className="w-8 h-8 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 0 1 .865-.501 48.172 48.172 0 0 0 3.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
      </svg>
    ),
  },
  {
    titleKey: 'help.tools.3.title',
    descriptionKey: 'help.tools.3.description',
    icon: (
      <svg className="w-8 h-8 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
      </svg>
    ),
  },
];

const gettingStarted = [
  { titleKey: 'help.steps.0.title', descriptionKey: 'help.steps.0.description' },
  { titleKey: 'help.steps.1.title', descriptionKey: 'help.steps.1.description' },
  { titleKey: 'help.steps.2.title', descriptionKey: 'help.steps.2.description' },
];

const AiHelp = () => {
  const { t } = useTranslation('ai');
  const { openAssistant } = useAssistant();

  return (
    <div>
      <PageHeader
        title={t('help.pageTitle')}
        actions={
          <Button variant="primary" onClick={() => openAssistant()} className="gap-1.5">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
            </svg>
            {t('help.openAssistant')}
          </Button>
        }
      />

      <Card className="mt-4">
        <h2 className="text-lg font-semibold text-slate-800">{t('help.gettingStarted')}</h2>
        <p className="text-sm text-slate-600 mt-1">
          {t('help.intro')}
        </p>
        <ol className="mt-4 space-y-4">
          {gettingStarted.map((step, index) => (
            <li key={step.titleKey} className="flex gap-3">
              <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-semibold text-primary-700">
                {index + 1}
              </span>
              <div>
                <h3 className="text-sm font-semibold text-slate-800">{t(step.titleKey)}</h3>
                <p className="text-sm text-slate-600 mt-0.5">{t(step.descriptionKey)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <h2 className="text-lg font-semibold text-slate-800 mt-6">{t('help.canDoTitle')}</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
        {aiTools.map((tool) => (
          <Card key={tool.titleKey} className="flex flex-col min-h-[200px]">
            <div className="mb-3">{tool.icon}</div>
            <h3 className="text-lg font-semibold text-slate-800">{t(tool.titleKey)}</h3>
            <p className="text-sm text-slate-600 mt-2">{t(tool.descriptionKey)}</p>
            <div className="mt-auto pt-4">
              <Button variant="secondary" size="sm" onClick={() => openAssistant()}>
                {t('help.tryIt')}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default AiHelp;
