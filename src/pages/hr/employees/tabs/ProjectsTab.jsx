import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../../../../components/ui/Card';
import Badge from '../../../../components/ui/Badge';
import { DataTable } from '../../../../components/table';
import hrService from '../../../../services/hrService';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';

const statusColors = {
  draft: 'gray', not_started: 'gray', planning: 'blue', in_progress: 'blue',
  on_hold: 'yellow', review: 'yellow', completed: 'green', cancelled: 'red',
};

const buildColumns = () => [
  { key: 'name', label: i18n.t('hr:fields.name'), sortable: false },
  { key: 'status', label: i18n.t('hr:fields.status'), sortable: false, render: (v) => <Badge color={statusColors[v] || 'gray'}>{v}</Badge> },
  { key: 'priority', label: i18n.t('hr:fields.priority'), sortable: false, render: (v) => v || '—' },
  { key: 'start_date', label: i18n.t('hr:projectsTab.start'), sortable: false, render: (v) => v || '—' },
  { key: 'due_date', label: i18n.t('hr:fields.due'), sortable: false, render: (v) => v || '—' },
];

export default function ProjectsTab({ employee }) {
  const { t } = useTranslation('hr');
  const columns = buildColumns();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await hrService.getEmployeeProjects(employee.id);
        if (active) setItems(res.data?.items || []);
      } catch (e) {
        console.error('Failed to load employee projects', e);
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [employee.id]);

  return (
    <Card>
      <h3 className="mb-4 text-base font-semibold text-slate-900">{t('projectsTab.title')}{items.length ? ` (${items.length})` : ''}</h3>
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
        <DataTable
          columns={columns}
          data={items}
          loading={loading}
          emptyMessage={employee.user_id ? t('projectsTab.empty') : t('projectsTab.emptyHint')}
          onRowClick={(p) => navigate(`/projects/${p.id}`)}
          hideToolbar
        />
      </div>
    </Card>
  );
}
