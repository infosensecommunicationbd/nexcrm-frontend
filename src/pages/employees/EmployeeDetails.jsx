import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge, Card, LoadingState, EmptyState, ErrorState,
  RecordDetailShell, RecordMetaCard, InlineField, CopyButton,
} from '../../components';
import { formatDate } from '../../utils/formatters';
import employeeService from '../../services/employeeService';
import SummarizeButton from '../../components/ai/SummarizeButton';
import { useToast } from '../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../utils/apiError';

const roleFormOptions = [
  { value: 1, label: 'System Admin' },
  { value: 2, label: 'Organization' },
  { value: 3, label: 'Sales' },
  { value: 4, label: 'Support Agent' },
  { value: 5, label: 'Employee' },
];

const roleBadgeColor = {
  'super-admin': 'red',
  organization: 'blue',
  sales: 'green',
  'support-agent': 'yellow',
  employee: 'gray',
};

const ICONS = {
  overview: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
};

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
}

export default function EmployeeDetails() {
  const { t } = useTranslation('hr');
  const { id } = useParams();
  const navigate = useNavigate();
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const toast = useToast();

  const fetchEmployee = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const response = await employeeService.getById(id);
      setEmployee(response.data);
    } catch (err) {
      if (!silent) setError(err.message || t('employees.loadOneFailed'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchEmployee(); }, [fetchEmployee]);

  const saveField = async (field, value) => {
    try {
      await employeeService.update(id, { [field]: value === '' ? null : value });
      await fetchEmployee({ silent: true });
      toast.success(t('employees.saved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'user' }));
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchEmployee} />;
  if (!employee) return <EmptyState title={t('employees.notFound')} />;

  const roleSlug = employee.role?.slug || '';
  const roleName = employee.role?.name || roleSlug;

  const avatar = (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-sm font-bold text-primary-700">
      {getInitials(employee.name)}
    </div>
  );

  const badges = roleSlug ? <Badge color={roleBadgeColor[roleSlug] || 'gray'}>{roleName}</Badge> : null;

  const subtitle = (
    <div className="flex flex-wrap items-center gap-y-0.5">
      {employee.email ? (
        <span className="inline-flex items-center break-all">{employee.email}<CopyButton value={employee.email} label={t('employees.copyEmail')} /></span>
      ) : null}
      <span className="mx-1.5 text-slate-300">·</span>
      <span className="text-slate-400">{t('employees.joined')} <span className="font-medium text-slate-600">{formatDate(employee.created_at)}</span></span>
    </div>
  );

  return (
    <RecordDetailShell
      pageTitle={employee.name}
      avatar={avatar}
      title={employee.name}
      badges={badges}
      subtitle={subtitle}
      onBack={() => navigate('/users')}
      backLabel={t('employees.users')}
      actions={<SummarizeButton entity="user" id={employee.id} />}
      tabs={[{ key: 'overview', label: t('employees.overview'), icon: ICONS.overview }]}
      activeTab="overview"
      onTabChange={() => {}}
    >
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <Card className="!p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('employees.userDetails')}</h3>
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <InlineField label={t('fields.name')} value={employee.name} onSave={(v) => saveField('name', v)} />
              <InlineField label={t('fields.email')} value={employee.email} type="email" copyable onSave={(v) => saveField('email', v)} />
              <InlineField
                label={t('fields.role')}
                value={employee.role_id}
                options={roleFormOptions.map((o) => ({ ...o, label: t(`roles.${({ 1: 'systemAdmin', 2: 'organization', 3: 'sales', 4: 'supportAgent', 5: 'employee' })[o.value] || 'employee'}`) }))}
                display={() => (roleSlug ? <Badge color={roleBadgeColor[roleSlug] || 'gray'}>{roleName}</Badge> : <span className="text-slate-400">—</span>)}
                onSave={(v) => saveField('role_id', v)}
              />
            </div>
          </Card>
        </div>
        <div className="space-y-3">
          <RecordMetaCard
            createdAt={employee.created_at}
            updatedAt={employee.updated_at}
            extraRows={[{ label: t('fields.role'), value: roleSlug ? <Badge color={roleBadgeColor[roleSlug] || 'gray'}>{roleName}</Badge> : '—' }]}
          />
        </div>
      </div>
    </RecordDetailShell>
  );
}
