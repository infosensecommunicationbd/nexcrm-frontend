import { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Badge from '../../../../components/ui/Badge';
import Select from '../../../../components/ui/Select';
import Tooltip from '../../../../components/ui/Tooltip';
import { DataTable } from '../../../../components/table';
import hrService from '../../../../services/hrService';
import {
  TASK_STATUS_BADGE_COLOR as STATUS_COLORS,
  TASK_STATUS_LABELS as STATUS_LABELS,
  TASK_PRIORITY_BADGE_COLOR as PRIORITY_COLORS,
  TASK_PRIORITY_LABELS as PRIORITY_LABELS,
  TASK_STATUS_OPTIONS,
  withAllOption,
} from '../../../../constants/crmOptions';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';

const COMPLETED = ['completed', 'done', 'closed'];

const isCompleted = (t) => COMPLETED.includes(t.status);
const isOverdue = (t) => !isCompleted(t) && !['cancelled', 'failed'].includes(t.status) && t.days_until_due != null && t.days_until_due < 0;
const dueDay = (t) => (t.due_date ? String(t.due_date).slice(0, 10) : '—');

const buildColumns = () => [
  { key: 'title', label: i18n.t('hr:fields.task'), sortable: false },
  { key: 'project_name', label: i18n.t('hr:fields.project'), sortable: false, render: (v) => v || '—' },
  { key: 'priority', label: i18n.t('hr:fields.priority'), sortable: false, render: (v) => <Badge color={PRIORITY_COLORS[v] || 'gray'}>{PRIORITY_LABELS[v] || v || i18n.t('hr:options.none')}</Badge> },
  { key: 'status', label: i18n.t('hr:fields.status'), sortable: false, render: (v) => <Badge color={STATUS_COLORS[v] || 'gray'}>{STATUS_LABELS[v] || v}</Badge> },
  { key: 'due_date', label: i18n.t('hr:fields.dueDate'), sortable: false, render: (_, row) => <span className={isOverdue(row) ? 'font-semibold text-red-600' : ''}>{dueDay(row)}</span> },
];

export default function TasksTab({ employee }) {
  const { t } = useTranslation('hr');
  const columns = buildColumns();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        // archived: 'all' so completed (archived) tasks still count in the summary.
        const res = await hrService.getEmployeeTasks(employee.id, { per_page: 100, archived: 'all' });
        if (active) setTasks(res.data?.items || []);
      } catch (e) {
        console.error('Failed to load employee tasks', e);
        if (active) setTasks([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [employee.id]);

  const filtered = useMemo(
    () => (statusFilter ? tasks.filter((t) => t.status === statusFilter) : tasks),
    [tasks, statusFilter]
  );

  const summary = useMemo(() => ({
    total: tasks.length,
    open: tasks.filter((t) => !isCompleted(t)).length,
    overdue: tasks.filter((t) => isOverdue(t)).length,
    completed: tasks.filter((t) => isCompleted(t)).length,
  }), [tasks]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={t('tasksTab.totalTasks')} value={summary.total} />
        <Stat label={t('tasksTab.open')} value={summary.open} accent="blue" />
        <Stat label={t('status.overdue')} value={summary.overdue} accent="red" />
        <Stat label={t('status.completed')} value={summary.completed} accent="green" />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h4 className="text-sm font-semibold text-slate-900">{t('tasksTab.title')}</h4>
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="task-status-filter" className="text-slate-500">{t('fields.status')}</label>
            <Tooltip title={t('tasksTab.filterByStatus')} description={t('tasksTab.filterHint')}>
              <span className="inline-flex">
                <Select
                  id="task-status-filter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  options={withAllOption(TASK_STATUS_OPTIONS)}
                  searchable={false}
                  className="w-36"
                />
              </span>
            </Tooltip>
          </div>
        </div>
        <DataTable
          columns={columns}
          data={filtered}
          loading={loading}
          emptyMessage={employee.user_id ? t('tasksTab.empty') : t('tasksTab.emptyHint')}
          onRowClick={(t) => navigate(`/tasks/${t.id}`)}
          hideToolbar
        />
      </div>
    </div>
  );
}

function Stat({ label, value, accent = 'slate' }) {
  const colors = {
    slate: 'text-slate-700',
    blue: 'text-primary-700',
    red: 'text-red-600',
    green: 'text-emerald-600',
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${colors[accent] || colors.slate}`}>{value}</div>
    </div>
  );
}
