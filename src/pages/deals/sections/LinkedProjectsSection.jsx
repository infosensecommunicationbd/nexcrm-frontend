import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Card, Badge, EmptyState, Button, AssociationPanel } from '../../../components';
import { formatDate } from '../../../utils/formatters';
import projectService from '../../../services/projectService';
import { getErrorMessage } from '../../../utils/apiError';
import { PROJECT_STATUS_BADGE_COLOR, PROJECT_STATUS_LABELS, PROJECT_STATUS_OPTIONS } from '../../../constants/crmOptions';

export default function LinkedProjectsSection({ projects = [], dealId, onChanged }) {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const [showAdd, setShowAdd] = useState(false);
  const [allProjects, setAllProjects] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const linkedIds = new Set(projects.map((p) => p.id));

  const loadProjects = useCallback(async () => {
    try {
      const res = await projectService.getAll({ per_page: 100 });
      setAllProjects(res.data?.items || []);
    } catch (e) { console.error('Failed to load projects', e); }
  }, []);

  useEffect(() => { if (showAdd) loadProjects(); }, [showAdd, loadProjects]);

  const openAdd = () => { setError(''); setShowAdd(true); };

  const linkExisting = async (linkId) => {
    if (!linkId) { setError(t('crm:sections.selectProjectToLink')); return; }
    setSaving(true); setError('');
    try {
      await projectService.update(linkId, { deal_id: dealId });
      setShowAdd(false);
      onChanged?.();
    } catch (e) {
      setError(getErrorMessage(e, { fallback: t('crm:sections.couldNotLinkProject') }));
    } finally {
      setSaving(false);
    }
  };

  const createNew = async (values) => {
    if (!values.name?.trim()) { setError(t('crm:sections.projectNameRequired')); return; }
    setSaving(true); setError('');
    try {
      await projectService.create({
        name: values.name.trim(),
        status: values.status || 'not_started',
        due_date: values.due_date || null,
        deal_id: dealId,
      });
      setShowAdd(false);
      onChanged?.();
    } catch (e) {
      setError(getErrorMessage(e, { fallback: t('crm:sections.couldNotCreateProject') }));
    } finally {
      setSaving(false);
    }
  };

  const linkOptions = allProjects
    .filter((p) => !linkedIds.has(p.id))
    .map((p) => ({ value: p.id, label: p.name }));

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-slate-800">{t('crm:sections.linkedProjects')}</h3>
        {dealId ? (
          <Button size="sm" onClick={openAdd}>{t('crm:sections.addProject')}</Button>
        ) : null}
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title={t('crm:sections.noLinkedProjects')}
          description={t('crm:sections.noLinkedProjectsDesc')}
          action={dealId ? <Button size="sm" onClick={openAdd}>{t('crm:sections.addProject')}</Button> : null}
        />
      ) : (
        <div className="space-y-3">
          {projects.map((p) => (
            <div key={p.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:bg-slate-50">
              <div>
                <button className="text-sm font-medium text-primary-600 hover:underline" onClick={() => navigate(`/projects/${p.id}`)}>
                  {p.name}
                </button>
                {p.project_id_code && <span className="ms-2 text-xs text-slate-400">{p.project_id_code}</span>}
                <div className="flex items-center gap-3 mt-1">
                  <Badge color={PROJECT_STATUS_BADGE_COLOR[p.status] || 'gray'}>{PROJECT_STATUS_LABELS[p.status] || p.status}</Badge>
                  {p.due_date && <span className="text-xs text-slate-500">{t('crm:shared.dueLabel', { date: formatDate(p.due_date) })}</span>}
                </div>
              </div>
              <div className="text-end">
                <div className="text-sm font-medium text-slate-700">{p.progress || 0}%</div>
                <div className="w-24 h-2 bg-slate-200 rounded-full mt-1">
                  <div className="h-full bg-primary-500 rounded-full" style={{ width: `${p.progress || 0}%` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <AssociationPanel
        isOpen={showAdd}
        onClose={() => setShowAdd(false)}
        title={t('crm:sections.addProjectToDeal')}
        thing={t('crm:fields.project')}
        linkOptions={linkOptions}
        onLink={linkExisting}
        createFields={[
          { name: 'name', label: t('crm:sections.projectName'), required: true },
          { name: 'status', label: t('crm:fields.status'), options: PROJECT_STATUS_OPTIONS },
          { name: 'due_date', label: t('crm:fields.dueDate'), type: 'date' },
        ]}
        onCreate={createNew}
        saving={saving}
        error={error}
      />
    </Card>
  );
}
