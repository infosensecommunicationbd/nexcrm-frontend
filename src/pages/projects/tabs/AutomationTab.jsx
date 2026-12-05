import { useTranslation } from 'react-i18next';
import { Card } from '../../../components';
import EnrolledWorkflows from '../../../components/automations/EnrolledWorkflows';
import useAutomationCatalog from '../../automations/useAutomationCatalog';

// One-line "when" copy per project trigger (i18n keys under projects:automation).
// The trigger list itself comes from the live backend catalog
// (GET /automation-catalog, cached per session with a static fallback while it
// loads) so this tab can't drift from what fires.
const TRIGGER_DESCRIPTION_KEYS = {
  project_created: 'automation.triggerProjectCreated',
  project_updated: 'automation.triggerProjectUpdated',
  project_status_changed: 'automation.triggerProjectStatusChanged',
  project_member_added: 'automation.triggerProjectMemberAdded',
  milestone_completed: 'automation.triggerMilestoneCompleted',
  project_overdue: 'automation.triggerProjectOverdue',
};

/**
 * Automation for a project: the workflows this project is enrolled in (with
 * manual enroll/unenroll) plus a read-only list of the project events that can
 * trigger an automation. Build the workflows themselves under Automations.
 */
export default function AutomationTab({ projectId }) {
  const { t } = useTranslation('projects');
  const catalog = useAutomationCatalog();
  const projectTriggers = [
    ...(catalog.triggerEvents?.projects || []),
    // Time-based project triggers live under the catalog's "Scheduled" module.
    ...(catalog.triggerEvents?.scheduled || []).filter((trigger) => String(trigger.value).startsWith('project_')),
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
      <div className="lg:col-span-2">
        <EnrolledWorkflows entityType="project" entityId={projectId} returnTo={`/projects/${projectId}?tab=automation`} />
      </div>
      <div>
        <Card>
          <h3 className="text-sm font-semibold text-slate-900 mb-1">{t('automation.triggersTitle')}</h3>
          <p className="text-xs text-slate-500 mb-3">{t('automation.introBefore')} <span className="font-medium text-slate-600">{t('automation.addWorkflow')}</span> {t('automation.introAfter')}</p>
          <ul className="space-y-2.5">
            {projectTriggers.map((trigger) => (
              <li key={trigger.value} className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-400" />
                <div>
                  <p className="text-sm font-medium text-slate-700">{trigger.label}</p>
                  {TRIGGER_DESCRIPTION_KEYS[trigger.value] && <p className="text-xs text-slate-500">{t(TRIGGER_DESCRIPTION_KEYS[trigger.value])}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
