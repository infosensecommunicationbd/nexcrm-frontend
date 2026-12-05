import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import PageHeader from '../../../components/ui/PageHeader';
import BackButton from '../../../components/ui/BackButton';
import Badge from '../../../components/ui/Badge';
import Card from '../../../components/ui/Card';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import Input from '../../../components/ui/Input';
import Textarea from '../../../components/ui/Textarea';
import KebabMenu from '../../../components/ui/KebabMenu';
import UserAvatar from '../../../components/ui/UserAvatar';
import ImageCropModal from '../../../components/media/ImageCropModal';
import SummarizeButton from '../../../components/ai/SummarizeButton';
import LoadingState from '../../../components/ui/LoadingState';
import ErrorState from '../../../components/ui/ErrorState';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { ROUTES } from '../../../constants/routes';
import hrService from '../../../services/hrService';
import { getErrorMessage } from '../../../utils/apiError';
import usePagePermissions from '../../../hooks/usePagePermissions';
import useAuth from '../../../hooks/useAuth';
import EmployeeIdCardModal from './EmployeeIdCardModal';
import AppointmentLetterModal from './AppointmentLetterModal';
import { hrEmployeeStatusBadge } from '../../../constants/crmOptions';

import ProfileTab from './tabs/ProfileTab';
import ProjectsTab from './tabs/ProjectsTab';
import TasksTab from './tabs/TasksTab';
import AttendanceTab from './tabs/AttendanceTab';
import LeavesTab from './tabs/LeavesTab';
import LeavesQuotaTab from './tabs/LeavesQuotaTab';
import TimesheetTab from './tabs/TimesheetTab';
import DocumentsTab from './tabs/DocumentsTab';
import EmergencyContactsTab from './tabs/EmergencyContactsTab';
import IncrementsTab from './tabs/IncrementsTab';
import GoalsTab from './tabs/GoalsTab';
import ReviewsTab from './tabs/ReviewsTab';
import IncentivesTab from './tabs/IncentivesTab';

const TABS = [
  { key: 'profile', labelKey: 'tabs.profile' },
  { key: 'projects', labelKey: 'tabs.projects' },
  { key: 'tasks', labelKey: 'tabs.tasks' },
  { key: 'attendance', labelKey: 'tabs.attendance' },
  { key: 'leaves', labelKey: 'tabs.leaves' },
  { key: 'leaves_quota', labelKey: 'tabs.leavesQuota' },
  { key: 'timesheet', labelKey: 'tabs.timesheet' },
  { key: 'documents', labelKey: 'tabs.documents' },
  { key: 'emergency_contacts', labelKey: 'tabs.emergencyContacts' },
  { key: 'increments', labelKey: 'tabs.increments' },
  { key: 'goals', labelKey: 'tabs.goals' },
  { key: 'reviews', labelKey: 'tabs.reviews' },
  { key: 'incentives', labelKey: 'tabs.incentives' },
];

const statusBadge = (employee) => {
  const badge = hrEmployeeStatusBadge(employee);
  return <Badge color={badge.color}>{badge.label}</Badge>;
};

const ROLE_LABEL_KEYS = {
  employee: 'roles.employee', sales: 'roles.sales', 'support-agent': 'roles.supportAgent',
  organization: 'roles.admin', 'super-admin': 'roles.systemAdmin',
};

function formatLastLogin(iso) {
  if (!iso) return i18n.t('hr:employees.never');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return i18n.t('hr:employees.never');
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function CountryFlag({ country }) {
  if (!country) return null;
  // Best-effort: try to convert ISO country code (2 letters) to flag emoji.
  // Falls back to country text for full names.
  const trimmed = country.trim();
  if (trimmed.length === 2) {
    const codePoints = trimmed
      .toUpperCase()
      .split('')
      .map((c) => 127397 + c.charCodeAt(0));
    return <span className="text-base" title={trimmed}>{String.fromCodePoint(...codePoints)}</span>;
  }
  return <span className="text-xs text-slate-500">{trimmed}</span>;
}

function StatBlock({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">{value ?? '—'}</p>
    </div>
  );
}


function Sidebar({ employee, stats, reportees }) {
  const { t } = useTranslation('hr');
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{t('fields.reportingTo')}</h4>
          <p className="text-sm text-slate-900">{employee.reporting_to_employee?.name || '—'}</p>
          {employee.reporting_to_employee?.designation?.name ? (
            <p className="text-xs text-slate-500">{employee.reporting_to_employee.designation.name}</p>
          ) : null}
        </Card>
        <Card>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{t('employees.reportingTeam')}</h4>
          {reportees.length === 0 ? (
            <p className="text-sm text-slate-400">—</p>
          ) : (
            <p className="text-sm text-slate-900">{t('employees.directReports', { count: reportees.length })}</p>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <h4 className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('employees.lateAttendance')}
            <span title={t('employees.lateAttendanceHint')} className="cursor-help text-slate-400">
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v4a1 1 0 11-2 0V9zm1-5a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" /></svg>
            </span>
          </h4>
          <p className="text-2xl font-semibold text-slate-900">{stats?.late_attendance ?? 0}</p>
        </Card>
        <Card>
          <h4 className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('employees.leavesTaken')}
            <span title={t('employees.leavesTakenHint')} className="cursor-help text-slate-400">
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9 9a1 1 0 012 0v4a1 1 0 11-2 0V9zm1-5a1 1 0 100 2 1 1 0 000-2z" clipRule="evenodd" /></svg>
            </span>
          </h4>
          <p className="text-2xl font-semibold text-slate-900">{(Number(stats?.leaves_taken) || 0).toString()}</p>
        </Card>
      </div>

      <Card>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{t('tabs.tasks')}</h4>
        {stats?.open_tasks ? (
          <p className="text-2xl font-semibold text-slate-900">{t('employees.openCount', { count: stats.open_tasks })}</p>
        ) : (
          <p className="py-4 text-center text-xs text-slate-400">{t('employees.notEnoughData')}</p>
        )}
      </Card>
    </div>
  );
}

export default function HrEmployeeDetails() {
  const { t } = useTranslation('hr');
  const { canEdit, canDelete } = usePagePermissions();
  const { user } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const editMode = searchParams.get('edit') === 'true';
  const activeTab = searchParams.get('tab') || 'profile';

  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [showIdCard, setShowIdCard] = useState(false);
  const [showLetter, setShowLetter] = useState(false);
  const [documentsRefreshKey, setDocumentsRefreshKey] = useState(0);
  const photoInputRef = useRef(null);

  // After a generated document (ID card / signed letter) is saved, refresh the
  // Documents tab and surface it.
  const onDocumentGenerated = () => {
    setDocumentsRefreshKey((k) => k + 1);
    setActiveTab('documents');
  };

  const loadEmployee = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await hrService.getEmployee(id);
      setEmployee(res.data);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('employees.theEmployee') }));
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadStats = useCallback(async () => {
    try {
      const res = await hrService.getEmployeeQuickStats(id);
      setStats(res.data);
    } catch (e) {
      console.error('Failed to load employee stats', e);
    }
  }, [id]);

  useEffect(() => {
    loadEmployee();
    loadStats();
  }, [loadEmployee, loadStats]);

  const setActiveTab = (tab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    next.delete('edit');
    setSearchParams(next);
  };

  const enterEditMode = () => {
    const next = new URLSearchParams(searchParams);
    next.set('edit', 'true');
    next.set('tab', 'profile');
    setSearchParams(next);
  };

  const exitEditMode = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('edit');
    setSearchParams(next);
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: t('employees.deleteTitle'),
      message: t('employees.deleteMessage', { name: employee?.name || t('employees.thisEmployee') }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await hrService.deleteEmployee(id);
      toast.success(t('employees.deleted'));
      navigate(ROUTES.HR_EMPLOYEES);
    } catch (err) {
      // Action failures toast — the full-page ErrorState is reserved for load failures.
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'employee' }));
    }
  };

  const [cropFile, setCropFile] = useState(null);

  // Open the cropper on pick; the framed square uploads on Save (the server
  // re-squares + derives the 512 main / 128 thumb from whatever it receives).
  const handlePhotoPick = (event) => {
    const file = event.target.files?.[0];
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (file) setCropFile(file);
  };

  const handlePhotoCropped = async (croppedFile) => {
    setUploadingPhoto(true);
    try {
      const res = await hrService.uploadEmployeePhoto(id, croppedFile);
      setEmployee(res.data);
      setCropFile(null);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'update', entity: 'photo', fallback: t('employees.uploadPhotoFailed') }));
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (loading) return <LoadingState message={t('employees.loadingEmployee')} />;
  if (error) return <ErrorState message={error} onRetry={loadEmployee} />;
  if (!employee) return <ErrorState message={t('employees.notFound')} />;

  const reportees = employee.reportees || [];
  const apiBase = import.meta.env.VITE_API_BASE_URL || '';
  const photoSrc = employee.profile_picture
    ? (employee.profile_picture.startsWith('http') ? employee.profile_picture : `${apiBase}${employee.profile_picture}`)
    : null;

  return (
    <div>
      <PageHeader
        title={t('employees.employeeDetails')}
        leftActions={<BackButton onClick={() => navigate(ROUTES.HR_EMPLOYEES || '/hr/employees')} label={t('employees.title')} />}
      />

      {/* Profile / quick-action card */}
      <Card className="mb-5">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="relative flex-shrink-0">
              <UserAvatar
                user={{ name: employee.name, avatar_url: photoSrc }}
                size={64}
                className="rounded-xl"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="absolute -bottom-1 -end-1 inline-flex h-6 w-6 items-center justify-center rounded-full border border-white bg-primary-600 text-white shadow hover:bg-primary-700 disabled:opacity-60"
                title={t('employees.uploadPhoto')}
              >
                <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
              <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoPick} />
              <ImageCropModal
                open={!!cropFile}
                file={cropFile}
                busy={uploadingPhoto}
                onCancel={() => setCropFile(null)}
                onCropped={handlePhotoCropped}
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900">
                  {employee.salutation ? `${employee.salutation} ` : ''}
                  {employee.name}
                </h2>
                <CountryFlag country={employee.country} />
                {statusBadge(employee)}
              </div>
              <p className="mt-0.5 text-sm text-slate-500">
                {employee.designation?.name || t('employees.noDesignation')} · {employee.department?.name || t('employees.noDepartment')}
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                {ROLE_LABEL_KEYS[employee.user_role_slug || employee.user_role] ? t(ROLE_LABEL_KEYS[employee.user_role_slug || employee.user_role]) : employee.user_role}
                {' · '}
                {t('employees.lastLogin')} {formatLastLogin(employee.last_login_at)}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
            <a
              href={employee.email ? `mailto:${employee.email}` : undefined}
              aria-disabled={!employee.email}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors md:px-4 md:py-2 md:text-sm ${
                employee.email
                  ? 'border-primary-200 bg-primary-50 text-primary-700 hover:bg-primary-100'
                  : 'pointer-events-none border-slate-200 bg-slate-50 text-slate-400'
              }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              {t('fields.email')}
            </a>
            <a
              href={employee.mobile ? `tel:${employee.mobile}` : undefined}
              aria-disabled={!employee.mobile}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors md:px-4 md:py-2 md:text-sm ${
                employee.mobile
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'pointer-events-none border-slate-200 bg-slate-50 text-slate-400'
              }`}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.95.68l1.5 4.49a1 1 0 01-.5 1.21l-2.26 1.13a11 11 0 005.52 5.52l1.13-2.26a1 1 0 011.21-.5l4.49 1.5a1 1 0 01.68.95V19a2 2 0 01-2 2h-1C9.72 21 3 14.28 3 6V5z" />
              </svg>
              {t('misc.call')}
            </a>
            <SummarizeButton entity="hremployee" id={id} />
            {canEdit && !editMode ? (
              <button
                type="button"
                onClick={enterEditMode}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 md:px-4 md:py-2 md:text-sm"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                </svg>
                {t('common:actions.edit')}
              </button>
            ) : null}
            <KebabMenu
              items={[
                { label: t('employees.idCardButton'), onClick: () => setShowIdCard(true) },
                { label: t('employees.appointmentLetterButton'), onClick: () => setShowLetter(true) },
                ...(canDelete ? [{ label: t('common:actions.delete'), danger: true, onClick: handleDelete }] : []),
              ]}
            />
          </div>
        </div>

        {/* Stats row */}
        <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <StatBlock label={t('employees.openTasks')} value={stats?.open_tasks ?? 0} />
          <StatBlock label={t('tabs.projects')} value={stats?.projects ?? 0} />
          <StatBlock label={t('employees.hoursLogged')} value={stats?.hours_logged ?? 0} />
          <StatBlock label={t('employees.tickets')} value={stats?.tickets ?? 0} />
        </div>
      </Card>

      {/* Tabs */}
      <div className="sticky top-0 z-20 mb-4 border-b border-slate-200 bg-white">
        {/* Right-edge fade so it reads as scrollable when tabs run past the viewport. */}
        <div className="pointer-events-none absolute inset-y-0 end-0 w-8 bg-gradient-to-l from-white to-transparent md:hidden" />
        <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label={t('employees.tabsLabel')}>
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors md:py-2 ${
                activeTab === tab.key
                  ? 'border-primary-500 text-primary-600'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
              }`}
            >
              {t(tab.labelKey)}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab content + sidebar */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className={activeTab === 'profile' ? 'lg:col-span-2' : 'lg:col-span-3'}>
          {activeTab === 'profile' && (
            <ProfileTab
              employee={employee}
              editMode={editMode}
              onSaved={(updated) => { setEmployee(updated); exitEditMode(); }}
              onPatched={setEmployee}
              onCancelEdit={exitEditMode}
            />
          )}
          {activeTab === 'projects' && <ProjectsTab employee={employee} />}
          {activeTab === 'tasks' && <TasksTab employee={employee} />}
          {activeTab === 'attendance' && <AttendanceTab employee={employee} />}
          {activeTab === 'leaves' && <LeavesTab employee={employee} />}
          {activeTab === 'leaves_quota' && <LeavesQuotaTab employee={employee} />}
          {activeTab === 'timesheet' && <TimesheetTab employee={employee} />}
          {activeTab === 'documents' && <DocumentsTab key={documentsRefreshKey} employee={employee} />}
          {activeTab === 'emergency_contacts' && <EmergencyContactsTab employee={employee} />}
          {activeTab === 'increments' && <IncrementsTab employee={employee} />}
          {activeTab === 'goals' && <GoalsTab employee={employee} />}
          {activeTab === 'reviews' && <ReviewsTab employee={employee} />}
          {activeTab === 'incentives' && <IncentivesTab employee={employee} />}
        </div>

        {activeTab === 'profile' && (
          <div className="lg:col-span-1">
            <Sidebar
              employee={employee}
              stats={stats}
              reportees={reportees}
            />
          </div>
        )}
      </div>

      <ConfirmDialogEl />

      <EmployeeIdCardModal
        isOpen={showIdCard}
        onClose={() => setShowIdCard(false)}
        employee={employee}
        photoSrc={photoSrc}
        orgName={user?.organization?.name}
        orgLogo={user?.organization?.logo_url}
        org={user?.organization}
        onSaved={onDocumentGenerated}
      />

      <AppointmentLetterModal
        isOpen={showLetter}
        onClose={() => setShowLetter(false)}
        employee={employee}
        hrSignerName={user?.name}
        onFinalized={onDocumentGenerated}
      />
    </div>
  );
}
