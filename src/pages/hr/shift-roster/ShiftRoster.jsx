import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../../../components/ui/Button';
import Select from '../../../components/ui/Select';
import Modal from '../../../components/ui/Modal';
import LabeledFilterDropdown from '../../../components/ui/LabeledFilterDropdown';
import LoadingState from '../../../components/ui/LoadingState';
import ErrorState from '../../../components/ui/ErrorState';
import DateRangePicker from '../../../components/ui/DateRangePicker';
import UserAvatar from '../../../components/ui/UserAvatar';
import Tooltip from '../../../components/ui/Tooltip';
import Checkbox from '../../../components/ui/Checkbox';
import Textarea from '../../../components/ui/Textarea';
import Badge from '../../../components/ui/Badge';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { ROUTES } from '../../../constants/routes';
import { usePageTitle } from '../../../contexts/PageTitleContext';
import { SHIFT_TYPE_OPTIONS, SHIFT_TYPE_SHORT_LABELS } from '../../../constants/crmOptions';
import hrService from '../../../services/hrService';
import useAuth from '../../../hooks/useAuth';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import { getErrorMessage } from '../../../utils/apiError';
import { fetchAllPages } from '../../../utils/exportCsv';

const VIEW_BUTTONS = [
  {
    id: 'list',
    labelKey: 'shifts.rosterView',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    ),
  },
  {
    id: 'time',
    labelKey: 'shifts.shiftHours',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 2h12M6 22h12M6 2l6 7 6-7M6 22l6-7 6 7" />
      </svg>
    ),
  },
  {
    id: 'settings',
    labelKey: 'attendance.settings',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <circle cx="12" cy="12" r="3" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09c0 .68.4 1.3 1.03 1.56a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.25.63.87 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09c-.68 0-1.3.4-1.51 1.03z" />
      </svg>
    ),
  },
];

const USER_ICON = (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <circle cx="12" cy="8" r="4" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 21c0-4.418 3.582-8 8-8s8 3.582 8 8" />
  </svg>
);

function escapeCsvField(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

// Roster-cell background classes (presentational). The shared
// SHIFT_TYPE_BADGE_COLOR exposes Badge color names, not these inline class
// combos, so the class strings live here; labels/options/short-labels come
// from the shared constants.
const shiftColors = {
  general: 'bg-green-100 text-green-800', morning: 'bg-primary-100 text-primary-800',
  evening: 'bg-purple-100 text-purple-800', night: 'bg-slate-700 text-white',
  day_off: 'bg-orange-100 text-orange-800',
};
const shiftLabels = SHIFT_TYPE_SHORT_LABELS;
const SHIFT_LABEL_KEYS = { day_off: 'shifts.dayOff', general: 'shifts.generalShift', morning: 'shifts.morningShift', evening: 'shifts.eveningShift', night: 'shifts.nightShift' };


function getWeekStart(d) {
  const x = new Date(d);
  x.setDate(x.getDate() - x.getDay() + 1); // Monday
  x.setHours(0, 0, 0, 0);
  return x;
}

function getWeekDates(startDate) {
  const start = getWeekStart(startDate);
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    dates.push(d);
  }
  return dates;
}

function getMonthDates(anchorDate) {
  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();
  const last = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: last }, (_, i) => new Date(year, month, i + 1));
}

function formatDate(d) { return d.toISOString().split('T')[0]; }
function formatDisplay(d) {
  return { day: new Intl.DateTimeFormat(i18n.language, { weekday: 'short' }).format(d).toUpperCase(), date: d.getDate(), month: new Intl.DateTimeFormat(i18n.language, { month: 'short' }).format(d).toUpperCase() };
}

export default function ShiftRoster() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const shiftOptions = SHIFT_TYPE_OPTIONS.map((o) => ({ ...o, label: t(SHIFT_LABEL_KEYS[o.value] || o.value) }));
  const shiftLabelFor = (v) => t(SHIFT_LABEL_KEYS[v] || v);
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  usePageTitle(t('shifts.roster'));

  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [rangeView, setRangeView] = useState('weekly');
  const [roster, setRoster] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [allEmployees, setAllEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateData, setUpdateData] = useState({ employee: null, date: null, shift_type: 'day_off', remark: '' });
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState('list');

  // Shift hours (time) view state
  const [timeRange, setTimeRange] = useState({ from: '', to: '' });
  const [timeShiftFilter, setTimeShiftFilter] = useState('');
  const [timePerPage, setTimePerPage] = useState(50);
  const [timePage, setTimePage] = useState(1);
  const [timeSelected, setTimeSelected] = useState([]);

  const rangeDates = useMemo(
    () => (rangeView === 'monthly' ? getMonthDates(anchorDate) : getWeekDates(anchorDate)),
    [anchorDate, rangeView]
  );

  const fetchRoster = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = {
        start_date: formatDate(rangeDates[0]),
        end_date: formatDate(rangeDates[rangeDates.length - 1]),
      };
      if (departmentFilter) params.department_id = departmentFilter;
      const res = await hrService.getShiftRoster(params);
      setRoster(res.data?.roster || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'the shift roster' }));
    } finally {
      setLoading(false);
    }
  }, [rangeDates, departmentFilter]);

  useEffect(() => {
    hrService.getDepartments({ per_page: 100 }).then((res) => setDepartments(res.data?.items || [])).catch((e) => { console.error('Failed to load departments', e); });
    fetchAllPages(hrService.getEmployees).then(setAllEmployees).catch((e) => { console.error('Failed to load employees', e); });
  }, []);

  useEffect(() => { fetchRoster(); }, [fetchRoster]);

  const navigateRange = (direction) => {
    const d = new Date(anchorDate);
    if (rangeView === 'monthly') {
      d.setDate(1);
      d.setMonth(d.getMonth() + direction);
    } else {
      d.setDate(d.getDate() + direction * 7);
    }
    setAnchorDate(d);
  };

  const filteredRoster = useMemo(() => {
    return roster.filter((row) => {
      if (employeeFilter && String(row.employee.id) !== String(employeeFilter)) return false;
      return true;
    });
  }, [roster, employeeFilter]);

  const openUpdateShift = (employee, date) => {
    const existingShift = roster.find((r) => r.employee.id === employee.id)?.shifts
      ?.find((s) => s.date === formatDate(date));
    setUpdateData({
      employee, date,
      shift_type: existingShift?.shift_type || 'day_off',
      remark: existingShift?.remark || '',
    });
    setShowUpdateModal(true);
  };

  const handleSaveShift = async () => {
    setSaving(true);
    try {
      await hrService.assignShift({
        employee_id: updateData.employee.id,
        date: formatDate(updateData.date),
        shift_type: updateData.shift_type,
        remark: updateData.remark,
      });
      setShowUpdateModal(false);
      fetchRoster();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'shift' }));
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const header = [t('status.employee'), t('status.designation'), ...rangeDates.map((d) => {
      const info = formatDisplay(d);
      return `${info.day} ${info.date} ${info.month}`;
    })];
    const rows = filteredRoster.map((row) => {
      const cells = [row.employee.name || '', row.employee.designation || ''];
      rangeDates.forEach((date) => {
        const shift = row.shifts?.find((s) => s.date === formatDate(date));
        cells.push(shift ? shiftLabelFor(shift.shift_type) : '');
      });
      return cells;
    });
    const csv = [header, ...rows].map((r) => r.map(escapeCsvField).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shift-roster-${formatDate(rangeDates[0])}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const rangeLabel = useMemo(() => {
    if (rangeView === 'monthly') {
      return `${t(`months.${['january','february','march','april','may','june','july','august','september','october','november','december'][anchorDate.getMonth()]}`)} ${anchorDate.getFullYear()}`;
    }
    const s = rangeDates[0];
    const e = rangeDates[rangeDates.length - 1];
    const ms = (d) => new Intl.DateTimeFormat(i18n.language, { month: 'short' }).format(d);
    return `${s.getDate()} ${ms(s)} - ${e.getDate()} ${ms(e)}`;
  }, [rangeDates, rangeView, anchorDate, t]);

  const employeeOptions = useMemo(() => {
    const opts = [{ value: '', label: t('status.all') }];
    allEmployees.forEach((e) => opts.push({
      value: String(e.id),
      label: e.name,
      profile_picture: e.profile_picture || null,
      email: e.email || null,
    }));
    return opts;
  }, [allEmployees, t]);

  const renderEmployeeOption = (opt) => {
    if (opt.value === '') {
      return <span className="truncate">{opt.label}</span>;
    }
    const isMe = currentUser?.email && opt.email && currentUser.email === opt.email;
    return (
      <div className="flex min-w-0 items-center gap-2">
        <UserAvatar user={{ name: opt.label, avatar_url: opt.profile_picture }} size={28} className="flex-shrink-0" />
        <span className="truncate">{opt.label}</span>
        {isMe ? (
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-white">{t('attendance.itsYou')}</span>
        ) : null}
      </div>
    );
  };

  const rangeViewOptions = [
    { value: 'weekly', label: t('shifts.weeklyView') },
    { value: 'monthly', label: t('shifts.monthlyView') },
  ];

  const uniqueDepartmentOptions = useMemo(
    () => buildNamedOptions(departments, t('shifts.allDepartmentsTitle')),
    [departments]
  );

  // Flatten roster -> per-shift rows for the Shift Hours table view.
  const timeRows = useMemo(() => {
    const fromTs = timeRange.from ? new Date(timeRange.from).getTime() : -Infinity;
    const toTs = timeRange.to ? new Date(timeRange.to).getTime() : Infinity;
    const rows = [];
    for (const r of roster) {
      if (employeeFilter && String(r.employee.id) !== String(employeeFilter)) continue;
      for (const s of r.shifts || []) {
        if (timeShiftFilter && s.shift_type !== timeShiftFilter) continue;
        const ts = new Date(s.date).getTime();
        if (ts < fromTs || ts > toTs) continue;
        rows.push({
          key: `${r.employee.id}-${s.date}`,
          employee: r.employee,
          shift_type: s.shift_type,
          date: s.date,
          remark: s.remark || '',
        });
      }
    }
    rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return rows;
  }, [roster, employeeFilter, timeShiftFilter, timeRange]);

  const timeShiftOptions = useMemo(
    () => [{ value: '', label: t('status.all') }, ...shiftOptions],
    [t]
  );

  const timeTotal = timeRows.length;
  const timePageStart = (timePage - 1) * timePerPage;
  const timePageEnd = Math.min(timePageStart + timePerPage, timeTotal);
  const timePageRows = useMemo(
    () => timeRows.slice(timePageStart, timePageEnd),
    [timeRows, timePageStart, timePageEnd]
  );
  const timeTotalPages = Math.max(1, Math.ceil(timeTotal / timePerPage));

  useEffect(() => {
    if (timePage > timeTotalPages) setTimePage(timeTotalPages);
  }, [timePage, timeTotalPages]);

  const handleExportTime = () => {
    const header = [t('status.employee'), t('shifts.employeeShift'), t('status.date'), t('shifts.reason'), t('status.statusLabel')];
    const rows = timeRows.map((r) => [
      r.employee.name || '',
      shiftLabelFor(r.shift_type),
      r.date,
      r.remark,
      t('status.active'),
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvField).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shift-hours-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const formatDateDisplay = (iso) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d} ${new Intl.DateTimeFormat(i18n.language, { month: 'short' }).format(new Date(Number(y), Number(m) - 1, Number(d)))} ${y}`;
  };

  if (loading && roster.length === 0) return <LoadingState message={t('shifts.loading')} />;
  if (error && roster.length === 0) return <ErrorState message={error} onRetry={fetchRoster} />;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'time' ? (
            <>
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <span>{t('myTime.duration')}</span>
                <DateRangePicker
                  value={timeRange}
                  onChange={setTimeRange}
                  placeholder={t('shifts.startToEnd')}
                  align="left"
                />
              </div>
              <LabeledFilterDropdown
                icon={USER_ICON}
                label={t('status.employee')}
                value={employeeFilter}
                options={employeeOptions}
                onChange={setEmployeeFilter}
                minWidth={160}
                searchable
                renderOption={renderEmployeeOption}
              />
              <LabeledFilterDropdown
                label={t('shifts.employeeShifts')}
                value={timeShiftFilter}
                options={timeShiftOptions}
                onChange={setTimeShiftFilter}
                minWidth={160}
              />
            </>
          ) : (
            <>
              <LabeledFilterDropdown
                icon={USER_ICON}
                label={t('status.employee')}
                value={employeeFilter}
                options={employeeOptions}
                onChange={setEmployeeFilter}
                minWidth={160}
                searchable
                renderOption={renderEmployeeOption}
              />
              <LabeledFilterDropdown
                value={rangeView}
                options={rangeViewOptions}
                onChange={setRangeView}
                minWidth={150}
              />
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Tooltip title={tc('actions.export')} description={t('shifts.downloadCsvDescription')}>
            <span className="inline-flex">
              <Button
                variant="secondary"
                onClick={viewMode === 'time' ? handleExportTime : handleExport}
                disabled={viewMode === 'time' ? timeRows.length === 0 : filteredRoster.length === 0}
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 20V8m0 0-4 4m4-4 4 4M4 4h16" />
                </svg>
                {tc('actions.export')}
              </Button>
            </span>
          </Tooltip>

          <div className="inline-flex items-center overflow-visible rounded-lg border border-slate-200 bg-white">
            {VIEW_BUTTONS.map((btn, idx) => {
              const isActive = viewMode === btn.id;
              return (
                <div key={btn.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (btn.id === 'settings') {
                        navigate(`${ROUTES.SETTINGS}?tab=hr_portal&sub=attendance`);
                        return;
                      }
                      setViewMode(btn.id);
                    }}
                    aria-label={t(btn.labelKey)}
                    aria-pressed={isActive}
                    className={`flex h-9 w-10 items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-200 ${
                      idx === 0 ? 'rounded-s-lg' : 'border-s border-slate-200'
                    } ${idx === VIEW_BUTTONS.length - 1 ? 'rounded-e-lg' : ''} ${
                      isActive
                        ? 'bg-primary-600 text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {btn.icon}
                  </button>
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100"
                  >
                    {t(btn.labelKey)}
                    <span className="absolute left-1/2 top-full -translate-x-1/2 -translate-y-[1px] border-4 border-transparent border-t-slate-900" />
                  </div>
                </div>
              );
            })}
          </div>

          {viewMode === 'time' ? null : (
            <Tooltip title={t('shifts.assignBulk')} description={t('shifts.assignBulkDescription')}>
              <span className="inline-flex">
                <Button onClick={() => navigate(ROUTES.HR_SHIFT_ROSTER_BULK)}>{t('shifts.assignBulk')}</Button>
              </span>
            </Tooltip>
          )}
        </div>
      </div>

      {viewMode === 'time' ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <Checkbox
                      aria-label={t('shifts.selectAll')}
                      checked={timePageRows.length > 0 && timeSelected.length === timePageRows.length}
                      indeterminate={timeSelected.length > 0 && timeSelected.length < timePageRows.length}
                      onChange={(e) => setTimeSelected(e.target.checked ? timePageRows.map((r) => r.key) : [])}
                    />
                  </th>
                  <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('status.employee')}</th>
                  <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('shifts.employeeShift')}</th>
                  <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('status.date')}</th>
                  <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('shifts.reason')}</th>
                  <th className="px-4 py-3 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('status.statusLabel')}</th>
                  <th className="px-4 py-3 text-end text-xs font-semibold uppercase tracking-wider text-slate-500">{t('shifts.action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {timePageRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">
                      {t('shifts.noDataInTable')}
                    </td>
                  </tr>
                ) : (
                  timePageRows.map((row) => {
                    const isChecked = timeSelected.includes(row.key);
                    const shiftLabel = shiftLabelFor(row.shift_type);
                    return (
                      <tr key={row.key} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3">
                          <Checkbox
                            aria-label={t('shifts.selectEmployeeNamed', { name: row.employee.name })}
                            checked={isChecked}
                            onChange={(e) => setTimeSelected((prev) => e.target.checked ? [...prev, row.key] : prev.filter((k) => k !== row.key))}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <UserAvatar user={{ name: row.employee?.name, avatar_url: row.employee?.profile_picture }} size={32} className="flex-shrink-0" />
                            <div>
                              <div className="text-sm font-medium text-slate-900">{row.employee.name}</div>
                              <div className="text-xs text-slate-500">{row.employee.designation || '-'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-700">
                          <span className={`inline-flex items-center rounded px-2 py-1 text-xs font-medium ${shiftColors[row.shift_type] || 'bg-slate-100 text-slate-700'}`}>
                            {shiftLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-700">{formatDateDisplay(row.date)}</td>
                        <td className="px-4 py-3 text-sm text-slate-700">{row.remark || '—'}</td>
                        <td className="px-4 py-3">
                          <Badge color="green">{t('status.active')}</Badge>
                        </td>
                        <td className="px-4 py-3 text-end">
                          <Tooltip title={tc('actions.edit')} description={t('shifts.editShiftDescription')}>
                            <button
                              type="button"
                              onClick={() => openUpdateShift(row.employee, new Date(row.date))}
                              className="text-sm font-medium text-primary-600 hover:underline"
                            >
                              {tc('actions.edit')}
                            </button>
                          </Tooltip>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
            <div className="flex items-center gap-2">
              <span>{t('shifts.show')}</span>
              <Select
                value={String(timePerPage)}
                onChange={(e) => { setTimePerPage(Number(e.target.value)); setTimePage(1); }}
                options={[10, 25, 50, 100].map((n) => ({ value: String(n), label: String(n) }))}
                searchable={false}
                className="w-20"
              />
              <span>{t('shifts.entries')}</span>
            </div>
            <div className="flex items-center gap-3">
              <span>
                {t('shifts.showingEntries', { from: timeTotal === 0 ? 0 : timePageStart + 1, to: timePageEnd, total: timeTotal })}
              </span>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={timePage <= 1}
                  onClick={() => setTimePage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1 text-sm text-slate-500 disabled:cursor-not-allowed disabled:opacity-50 hover:bg-slate-50"
                >
                  {tc('actions.previous')}
                </button>
                <button
                  type="button"
                  disabled={timePage >= timeTotalPages}
                  onClick={() => setTimePage((p) => Math.min(timeTotalPages, p + 1))}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1 text-sm text-slate-500 disabled:cursor-not-allowed disabled:opacity-50 hover:bg-slate-50"
                >
                  {tc('actions.next')}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Select id="roster-dept" value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                options={uniqueDepartmentOptions}
                searchable
                className="w-44" />
            </div>
            <div className="flex items-center gap-2">
              <Tooltip title={t('myTime.previous')} description={t('shifts.previousDescription')}>
                <button onClick={() => navigateRange(-1)} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors">
                  <svg className="w-4 h-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
              </Tooltip>
              <span className="text-sm font-medium text-slate-700 min-w-[140px] text-center">{rangeLabel}</span>
              <Tooltip title={t('myTime.next')} description={t('shifts.nextDescription')}>
                <button onClick={() => navigateRange(1)} className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors">
                  <svg className="w-4 h-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
              </Tooltip>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {Object.entries(shiftLabels).map(([key, label]) => (
                <span key={key} className={`px-2 py-1 rounded text-xs font-medium ${shiftColors[key]}`}>
                  {label} : {shiftLabelFor(key)}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Grid — full roster table (tablet and up) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-start text-xs font-semibold text-slate-500 uppercase tracking-wider min-w-[140px] sm:min-w-[200px] sticky start-0 bg-slate-50 z-10">{t('status.employee')}</th>
                {rangeDates.map((d) => {
                  const info = formatDisplay(d);
                  return (
                    <th key={formatDate(d)} className="px-2 py-3 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider min-w-[64px] sm:min-w-[100px]">
                      <div>{info.day}</div>
                      <div className="text-base font-bold text-slate-700">{info.date}</div>
                      <div>{info.month}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRoster.length === 0 ? (
                <tr><td colSpan={rangeDates.length + 1} className="py-12 text-center text-sm text-slate-500">{t('shifts.noEmployeesFound')}</td></tr>
              ) : (
                filteredRoster.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 sticky start-0 bg-white z-10">
                      <div className="flex items-center gap-3">
                        <UserAvatar user={{ name: row.employee?.name, avatar_url: row.employee?.profile_picture }} size={32} className="flex-shrink-0" />
                        <div>
                          <div className="text-sm font-medium text-slate-900">{row.employee.name}</div>
                          <div className="text-xs text-slate-500">{row.employee.designation || '-'}</div>
                        </div>
                      </div>
                    </td>
                    {rangeDates.map((date) => {
                      const shift = row.shifts?.find((s) => s.date === formatDate(date));
                      return (
                        <td key={formatDate(date)} className="px-2 py-3 text-center">
                          <Tooltip title={t('shifts.setShift')} description={t('shifts.setShiftDescription')}>
                            <button
                              onClick={() => openUpdateShift(row.employee, date)}
                              className={`inline-flex items-center justify-center w-10 h-10 rounded-lg text-xs font-semibold transition-all hover:ring-2 hover:ring-primary-300 ${
                                shift ? shiftColors[shift.shift_type] || 'bg-slate-100 text-slate-600' : 'bg-slate-50 text-slate-400 border border-dashed border-slate-300 hover:border-primary-400 hover:text-primary-600'
                              }`}
                            >
                              {shift ? shiftLabels[shift.shift_type] || '?' : '+'}
                            </button>
                          </Tooltip>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Grid — per-employee cards (phone) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredRoster.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">{t('shifts.noEmployeesFound')}</p>
          ) : (
            filteredRoster.map((row) => (
              <div key={row.employee.id} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <UserAvatar user={{ name: row.employee?.name, avatar_url: row.employee?.profile_picture }} size={32} className="flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-900">{row.employee.name}</div>
                    <div className="truncate text-xs text-slate-500">{row.employee.designation || '-'}</div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {rangeDates.map((date) => {
                    const shift = row.shifts?.find((s) => s.date === formatDate(date));
                    const info = formatDisplay(date);
                    return (
                      <button
                        key={formatDate(date)}
                        type="button"
                        onClick={() => openUpdateShift(row.employee, date)}
                        title={`${info.day} ${info.date} ${info.month}`}
                        className={`flex h-11 w-11 flex-col items-center justify-center rounded-lg text-[10px] font-semibold leading-none transition-all hover:ring-2 hover:ring-primary-300 ${
                          shift ? shiftColors[shift.shift_type] || 'bg-slate-100 text-slate-600' : 'border border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-primary-400 hover:text-primary-600'
                        }`}
                      >
                        <span className="opacity-70">{info.date}</span>
                        <span className="mt-0.5 text-xs">{shift ? shiftLabels[shift.shift_type] || '?' : '+'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      )}

      {/* Update Shift Modal */}
      <Modal isOpen={showUpdateModal} onClose={() => setShowUpdateModal(false)} title={t('shifts.updateShift')}
        placement="right"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowUpdateModal(false)}>{tc('actions.close')}</Button>
            <Button onClick={handleSaveShift} disabled={saving}>{saving ? tc('actions.loading') : tc('actions.save')}</Button>
          </>
        }
      >
        {updateData.employee && updateData.date && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-lg px-4 py-3">
              <p className="text-sm font-medium text-slate-900">
                {t('status.date')}: {updateData.date.toLocaleDateString(i18n.language, { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' })}
              </p>
              <div className="flex items-center gap-2 mt-2">
                <UserAvatar user={{ name: updateData.employee?.name, avatar_url: updateData.employee?.profile_picture }} size={32} />
                <div>
                  <div className="text-sm font-medium text-slate-900">{updateData.employee.name}</div>
                  <div className="text-xs text-slate-500">{updateData.employee.designation || '-'}</div>
                </div>
              </div>
            </div>
            <Select label={t('shifts.employeeShift')} id="shift-type" value={updateData.shift_type}
              onChange={(e) => setUpdateData({ ...updateData, shift_type: e.target.value })}
              options={shiftOptions} />
            <Textarea label={t('shifts.remark')} id="shift-remark" rows={3} value={updateData.remark}
              onChange={(e) => setUpdateData({ ...updateData, remark: e.target.value })} />
          </div>
        )}
      </Modal>
    </div>
  );
}
