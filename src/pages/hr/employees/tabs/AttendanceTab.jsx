import { useState, useEffect } from 'react';
import Card from '../../../../components/ui/Card';
import Badge from '../../../../components/ui/Badge';
import Tooltip from '../../../../components/ui/Tooltip';
import { DataTable } from '../../../../components/table';
import hrService from '../../../../services/hrService';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';

const statusColors = {
  present: 'green', absent: 'red', late: 'yellow', half_day: 'blue', leave: 'gray',
  on_leave: 'purple', holiday: 'yellow', day_off: 'gray',
};

const buildColumns = () => [
  { key: 'date', label: i18n.t('hr:fields.date'), sortable: false },
  { key: 'status', label: i18n.t('hr:fields.status'), sortable: false, render: (v) => <Badge color={statusColors[v] || 'gray'}>{v}</Badge> },
  { key: 'clock_in', label: i18n.t('hr:fields.clockIn'), sortable: false, render: (v) => v || '—' },
  { key: 'clock_out', label: i18n.t('hr:fields.clockOut'), sortable: false, render: (v) => v || '—' },
  { key: 'is_late', label: i18n.t('hr:status.late'), sortable: false, render: (v) => (v ? <Badge color="yellow">{i18n.t('hr:status.late')}</Badge> : <span className="text-slate-400">—</span>) },
  { key: 'is_half_day', label: i18n.t('hr:status.halfDay'), sortable: false, render: (v) => (v ? i18n.t('hr:attendanceTab.yes') : '—') },
];

export default function AttendanceTab({ employee }) {
  const { t } = useTranslation('hr');
  const columns = buildColumns();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });

  const fetchPage = async (page) => {
    setLoading(true);
    try {
      const res = await hrService.getEmployeeAttendance(employee.id, { per_page: 30, page });
      setItems(res.data?.items || []);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPage(1); }, [employee.id]);

  const lateCount = items.filter((r) => r.is_late).length;

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-900">{t('attendanceTab.title')}</h3>
        <span className="text-xs text-slate-500">
          {t('attendanceTab.recordsCount', { count: pagination.total })} · {t('attendanceTab.lateOnPage', { count: lateCount })}
        </span>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-white">
        <DataTable
          columns={columns}
          data={items}
          loading={loading}
          emptyMessage={t('attendanceTab.noRecords')}
          hideToolbar
        />
      </div>
      {pagination.last_page > 1 ? (
        <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
          <span>{t('attendanceTab.pageOf', { current: pagination.current_page, last: pagination.last_page })}</span>
          <div className="flex gap-2">
            <Tooltip title={t('common:actions.previous')} description={t('attendanceTab.previousHint')}>
              <button
                type="button"
                disabled={pagination.current_page <= 1}
                className="rounded border border-slate-200 px-3 py-1 disabled:opacity-40"
                onClick={() => fetchPage(pagination.current_page - 1)}
              >
                {t('common:actions.previous')}
              </button>
            </Tooltip>
            <Tooltip title={t('common:actions.next')} description={t('attendanceTab.nextHint')}>
              <button
                type="button"
                disabled={pagination.current_page >= pagination.last_page}
                className="rounded border border-slate-200 px-3 py-1 disabled:opacity-40"
                onClick={() => fetchPage(pagination.current_page + 1)}
              >
                {t('common:actions.next')}
              </button>
            </Tooltip>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
