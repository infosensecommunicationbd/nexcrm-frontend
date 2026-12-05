import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../../../components/ui/Button';
import Select from '../../../components/ui/Select';
import Modal from '../../../components/ui/Modal';
import LabeledFilterDropdown from '../../../components/ui/LabeledFilterDropdown';
import LoadingState from '../../../components/ui/LoadingState';
import ErrorState from '../../../components/ui/ErrorState';
import UserAvatar from '../../../components/ui/UserAvatar';
import Tooltip from '../../../components/ui/Tooltip';
import { usePageTitle } from '../../../contexts/PageTitleContext';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../constants/routes';
import hrService from '../../../services/hrService';
import { todayInput } from '../../../utils/formatters';
import { KpiCard } from '../../dashboard/advanced/AdvancedDashboardKpis';
import useAuth from '../../../hooks/useAuth';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import MarkAttendanceForm from './MarkAttendanceForm';
import MyTimePanel from './MyTimePanel';
import { getErrorMessage } from '../../../utils/apiError';
import { fetchAllPages } from '../../../utils/exportCsv';

// Icon + color are presentational and live here (not in the shared map);
// Labels are translated in-component via the hrTime status keys.
const statusSymbols = {
  holiday: { icon: '\u2605', color: 'text-yellow-500' },
  day_off: { icon: '\uD83D\uDCC5', color: 'text-slate-400' },
  present: { icon: '\u2713', color: 'text-green-600' },
  half_day: { icon: '\u2606', color: 'text-yellow-600' },
  late: { icon: '\u25CF', color: 'text-yellow-500' },
  absent: { icon: '\u2717', color: 'text-red-500' },
  on_leave: { icon: '\u2261', color: 'text-purple-500' },
};

const labelToStatus = {
  'Present': { status: 'present' },
  'Late': { status: 'present', is_late: true },
  'Half Day': { status: 'present', is_half_day: true },
  'Absent': { status: 'absent' },
  'On Leave': { status: 'on_leave' },
  'Day Off': { status: 'day_off' },
  'Holiday': { status: 'holiday' },
};

function escapeCsvField(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}


// Render an attendance location as readable text: the reverse-geocoded address
// captured at clock-in, else the raw coordinates, else a dash.
function formatLocation(address, lat, lng) {
  if (address) return address;
  if (lat != null && lng != null) return `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
  return '—';
}

// Badge background classes for the per-member detail rows (presentational; the
// shared ATTENDANCE_STATUS_BADGE_COLOR exposes Badge color names, not these
// inline class combos). Labels are translated in-component via hrTime status keys.
const PERSON_STATUS_BADGES = {
  present: 'bg-green-100 text-green-700',
  absent: 'bg-red-100 text-red-700',
  half_day: 'bg-yellow-100 text-yellow-700',
  on_leave: 'bg-purple-100 text-purple-700',
  day_off: 'bg-teal-100 text-teal-700',
  holiday: 'bg-amber-100 text-amber-700',
};

function formatTime12(t) {
  if (!t) return null;
  const [hStr, mStr] = String(t).split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const ampm = h < 12 ? 'am' : 'pm';
  return `${hour12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function minutesBetween(inStr, outStr) {
  const a = inStr ? String(inStr).split(':').map(Number) : null;
  const b = outStr ? String(outStr).split(':').map(Number) : null;
  if (!a || !b || Number.isNaN(a[0]) || Number.isNaN(b[0])) return 0;
  return Math.max(0, (b[0] * 60 + b[1]) - (a[0] * 60 + a[1]));
}

function formatHoursLong(mins) {
  if (!mins || mins <= 0) return '0s';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function formatDuration(inStr, outStr) {
  const a = inStr ? String(inStr).split(':').map(Number) : null;
  const b = outStr ? String(outStr).split(':').map(Number) : null;
  if (!a || !b) return null;
  const mins = (b[0] * 60 + b[1]) - (a[0] * 60 + a[1]);
  if (mins <= 0) return null;
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; }
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch === '\r') { /* swallow */ }
    else field += ch;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ''));
}

// Labeled view tabs for the attendance page (Dashboard TabBar style).
// Settings is no longer a tab — it lives as a gear button beside the tabs.
const VIEW_BUTTONS = [
  {
    id: 'list',
    labelKey: 'attendance.summary',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    ),
  },
  {
    id: 'person',
    labelKey: 'attendance.byMember',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <circle cx="12" cy="8" r="4" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 21c0-4.418 3.582-8 8-8s8 3.582 8 8" />
      </svg>
    ),
  },
  {
    id: 'time',
    labelKey: 'attendance.byHour',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
      </svg>
    ),
  },
  {
    id: 'group',
    labelKey: 'attendance.byLocation',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-6.268-7-11a7 7 0 1 1 14 0c0 4.732-7 11-7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
    ),
  },
];

// Personal time-tracking tab — shown to every internal role; the five tabs above are
// admin-only (they read HR attendance data, which only org admins can access).
const MY_TIME_TAB = {
  id: 'my-time',
  labelKey: 'attendance.myTime',
  icon: (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
    </svg>
  ),
};

const SETTINGS_ICON = (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <circle cx="12" cy="12" r="3" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09c0 .68.4 1.3 1.03 1.56a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.25.63.87 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09c-.68 0-1.3.4-1.51 1.03z" />
  </svg>
);

// Small inline "label: control" wrapper so every filter is clearly named.
function Field({ label, children }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      {children}
    </div>
  );
}

// Labeled underline tabs for switching attendance views (mirrors Dashboard TabBar).
function ViewTabBar({ active, onChange, tabs }) {
  const { t } = useTranslation('hrTime');
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
      {tabs.map((tab) => {
        const isActive = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              isActive
                ? 'border-primary-600 text-primary-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {tab.icon}
            {t(tab.labelKey)}
          </button>
        );
      })}
    </div>
  );
}

// "Today at a glance" tiles — mutually-exclusive status buckets for the current day.
const TODAY_TILES = [
  { key: 'present', labelKey: 'status.present', color: 'emerald', icon: 'M5 13l4 4L19 7' },
  { key: 'late', labelKey: 'status.late', color: 'amber', icon: 'M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z' },
  { key: 'half', labelKey: 'status.halfDay', color: 'violet', icon: 'M12 3a9 9 0 100 18 9 9 0 000-18zm0 0v18' },
  { key: 'absent', labelKey: 'status.absent', color: 'rose', icon: 'M6 18L18 6M6 6l12 12' },
  { key: 'onLeave', labelKey: 'status.onLeave', color: 'teal', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
];

function TodayStrip({ counts }) {
  const { t } = useTranslation('hrTime');
  if (!counts) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5">
        <p className="text-center text-sm text-slate-500">
          {t('attendance.todaySnapshotCurrentMonthOnly')}
        </p>
      </div>
    );
  }
  return (
    <div className="grid h-full grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {TODAY_TILES.map((tile) => (
        <KpiCard key={tile.key} label={t(tile.labelKey)} value={(counts[tile.key] ?? 0).toLocaleString()} icon={tile.icon} color={tile.color} />
      ))}
    </div>
  );
}

const MONTH_KEYS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

const HEADER_USER_ICON = (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <circle cx="12" cy="8" r="4" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 21c0-4.418 3.582-8 8-8s8 3.582 8 8" />
  </svg>
);


export default function AttendanceList({ initialView } = {}) {
  const { t, i18n } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const months = MONTH_KEYS.map((k, i) => ({ value: String(i + 1), label: t(`months.${k}`) }));
  const statusLabel = (s) => t(`status.${({ holiday: 'holiday', day_off: 'dayOff', present: 'present', half_day: 'halfDay', late: 'late', absent: 'absent', on_leave: 'onLeave' })[s] || s}`);
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  // Only org admins (and super-admin) may see/load the HR attendance views. Everyone
  // else gets just the personal "My Time" tab — and no admin data is ever fetched.
  const isAdmin = ['organization', 'super-admin'].includes(authUser?.role?.slug);
  const tabs = isAdmin ? [...VIEW_BUTTONS, MY_TIME_TAB] : [MY_TIME_TAB];
  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [departments, setDepartments] = useState([]);
  const [designationFilter, setDesignationFilter] = useState('');
  const [designations, setDesignations] = useState([]);
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [allEmployees, setAllEmployees] = useState([]);
  const { user: currentUser } = useAuth();
  const [attendance, setAttendance] = useState([]);
  const [daysInMonth, setDaysInMonth] = useState(30);
  // Non-admins fetch no attendance, so they must not start in a perpetual loading state.
  const [loading, setLoading] = useState(isAdmin);
  const [error, setError] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState(null);
  const [viewMode, setViewMode] = useState(
    initialView === 'my-time' ? 'my-time' : (isAdmin ? 'list' : 'my-time')
  );
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [detailsRow, setDetailsRow] = useState(null);
  const [empDropdownOpen, setEmpDropdownOpen] = useState(false);
  const [locationDate, setLocationDate] = useState(() => todayInput());
  const [lateFilter, setLateFilter] = useState('');
  const [markOpen, setMarkOpen] = useState(false);
  const fileInputRef = useRef(null);
  const empDropdownRef = useRef(null);

  useEffect(() => {
    if (!empDropdownOpen) return undefined;
    const handler = (e) => {
      if (empDropdownRef.current && !empDropdownRef.current.contains(e.target)) {
        setEmpDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [empDropdownOpen]);

  const fetchAttendance = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = { month, year };
      if (departmentFilter) params.department_id = departmentFilter;
      if (designationFilter) params.designation_id = designationFilter;
      if (employeeFilter) params.employee_id = employeeFilter;
      const res = await hrService.getAttendance(params);
      setAttendance(res.data?.attendance || []);
      setDaysInMonth(res.data?.days_in_month || 30);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'attendance' }));
    } finally {
      setLoading(false);
    }
  }, [month, year, departmentFilter, designationFilter, employeeFilter]);

  useEffect(() => {
    if (!isAdmin) return;
    hrService.getDepartments({ per_page: 100 }).then((res) => setDepartments(res.data?.items || [])).catch((e) => { console.error('Failed to load departments', e); });
    hrService.getDesignations({ per_page: 100 }).then((res) => setDesignations(res.data?.items || [])).catch((e) => { console.error('Failed to load designations', e); });
    fetchAllPages(hrService.getEmployees).then(setAllEmployees).catch((e) => { console.error('Failed to load employees', e); });
  }, [isAdmin]);

  useEffect(() => { if (isAdmin) fetchAttendance(); }, [fetchAttendance, isAdmin]);

  const getDayInfo = (dayNum) => {
    const d = new Date(parseInt(year), parseInt(month) - 1, dayNum);
    return { name: new Intl.DateTimeFormat(i18n.language, { weekday: 'short' }).format(d), isWeekend: d.getDay() === 0 || d.getDay() === 6 };
  };

  const getStatusForDay = (records, dayNum) => {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    const record = records?.find((r) => r.date === dateStr);
    if (record) {
      if (record.is_half_day) return 'half_day';
      if (record.is_late) return 'late';
      return record.status;
    }
    // No manually marked record — derive based on the current date.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const cellDate = new Date(parseInt(year), parseInt(month) - 1, dayNum);
    cellDate.setHours(0, 0, 0, 0);
    if (cellDate > today) return null;
    return 'absent';
  };

  // "Today at a glance" counts — only meaningful when the selected month/year is
  // the current month. Buckets mirror getStatusForDay (late/half are split out),
  // so they reconcile with the Summary grid.
  const isCurrentMonth = String(now.getMonth() + 1) === String(month) && String(now.getFullYear()) === String(year);
  const todayCounts = useMemo(() => {
    if (!isCurrentMonth) return null;
    const dayNum = new Date().getDate();
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    let present = 0, late = 0, half = 0, absent = 0, onLeave = 0;
    for (const row of attendance) {
      const rec = (row.records || []).find((r) => r.date === dateStr);
      let s;
      if (rec) {
        if (rec.is_half_day) s = 'half_day';
        else if (rec.is_late) s = 'late';
        else s = rec.status;
      } else {
        s = 'absent'; // today is never in the future
      }
      if (s === 'late') late += 1;
      else if (s === 'half_day') half += 1;
      else if (s === 'on_leave') onLeave += 1;
      else if (s === 'absent') absent += 1;
      else if (s === 'present') present += 1;
    }
    return { present, late, half, absent, onLeave };
  }, [attendance, isCurrentMonth, month, year]);

  const yearOptions = Array.from({ length: 5 }, (_, i) => {
    const y = now.getFullYear() - 2 + i;
    return { value: String(y), label: String(y) };
  });

  const departmentOptionsAll = useMemo(() => buildNamedOptions(departments, t('status.all')), [departments]);
  const departmentOptionsAllStringIds = useMemo(
    () => departmentOptionsAll.map((opt) => (opt.value === '' ? opt : { ...opt, value: String(opt.value) })),
    [departmentOptionsAll]
  );
  const departmentOptionsAllDepartments = useMemo(() => buildNamedOptions(departments, t('reviews.allDepartments')), [departments]);
  const designationOptionsAllStringIds = useMemo(
    () => buildNamedOptions(designations, t('status.all')).map((opt) => (opt.value === '' ? opt : { ...opt, value: String(opt.value) })),
    [designations]
  );

  useEffect(() => {
    if (viewMode !== 'person' || attendance.length === 0) return;
    const valid = attendance.some((a) => String(a.employee.id) === String(selectedEmployeeId));
    if (!valid) setSelectedEmployeeId(String(attendance[0].employee.id));
  }, [viewMode, attendance, selectedEmployeeId]);

  // Check-ins for the selected date, with their captured location (address/coords).
  const locationRows = useMemo(() => {
    if (!locationDate) return [];
    const rows = [];
    for (const row of attendance) {
      if (employeeFilter && String(row.employee.id) !== String(employeeFilter)) continue;
      if (departmentFilter && String(row.employee.department_id) !== String(departmentFilter)) continue;
      const rec = (row.records || []).find((r) => r.date === locationDate);
      if (!rec || !rec.clock_in) continue;
      if (lateFilter === 'late' && !rec.is_late) continue;
      if (lateFilter === 'on_time' && rec.is_late) continue;
      rows.push({ employee: row.employee, rec });
    }
    return rows;
  }, [attendance, locationDate, employeeFilter, departmentFilter, lateFilter]);

  // In the Location view, make the monthly attendance fetch follow the picked date.
  useEffect(() => {
    if (viewMode !== 'group' || !locationDate) return;
    const [y, m] = locationDate.split('-');
    if (y && m) {
      setYear(String(parseInt(y, 10)));
      setMonth(String(parseInt(m, 10)));
    }
  }, [viewMode, locationDate]);

  const personEmployee = useMemo(() => {
    if (viewMode !== 'person' || attendance.length === 0) return null;
    return attendance.find((a) => String(a.employee.id) === String(selectedEmployeeId)) || attendance[0];
  }, [viewMode, attendance, selectedEmployeeId]);

  const personStats = useMemo(() => {
    if (!personEmployee) return null;
    const records = personEmployee.records || [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let present = 0, late = 0, half = 0, absent = 0, holidays = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const rec = records.find((r) => r.date === dateStr);
      const cellDate = new Date(parseInt(year), parseInt(month) - 1, d);
      cellDate.setHours(0, 0, 0, 0);
      if (rec) {
        if (rec.status === 'holiday') holidays++;
        else if (rec.status === 'absent') absent++;
        else if (rec.status === 'present' || rec.is_late || rec.is_half_day) {
          present++;
          if (rec.is_late) late++;
          if (rec.is_half_day) half++;
        }
      } else if (cellDate <= today) {
        absent++;
      }
    }
    return { working: daysInMonth, present, late, half, absent, holidays };
  }, [personEmployee, daysInMonth, year, month]);

  const personRows = useMemo(() => {
    if (!personEmployee) return [];
    const records = personEmployee.records || [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const rows = [];
    for (let d = daysInMonth; d >= 1; d--) {
      const cellDate = new Date(parseInt(year), parseInt(month) - 1, d);
      cellDate.setHours(0, 0, 0, 0);
      if (cellDate > today) continue;
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const rec = records.find((r) => r.date === dateStr) || null;
      const dow = cellDate.getDay();

      let statusKey;
      if (rec) {
        if (rec.is_half_day) statusKey = 'half_day';
        else if (rec.status) statusKey = rec.status;
        else statusKey = 'present';
      } else {
        statusKey = 'absent';
      }

      rows.push({
        day: d,
        dateText: `${String(d).padStart(2, '0')}/${t(`months.${MONTH_KEYS[parseInt(month, 10) - 1]}`)}/${year}`,
        dayName: t(`weekdays.${['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][dow]}`),
        statusKey,
        record: rec,
      });
    }
    return rows;
  }, [personEmployee, daysInMonth, year, month]);

  const handleExport = () => {
    const monthLabel = months.find((m) => m.value === String(month))?.label || month;
    const header = ['employee_id', t('attendance.employeeName'), t('status.designation')];
    for (let d = 1; d <= daysInMonth; d++) {
      const info = getDayInfo(d);
      header.push(`${d} ${info.name}`);
    }
    header.push(t('status.total'));

    const rows = attendance.map((row) => {
      const cells = [row.employee.id, row.employee.name, row.employee.designation || ''];
      for (let d = 1; d <= daysInMonth; d++) {
        const status = getStatusForDay(row.records, d);
        cells.push(status ? statusLabel(status) : '-');
      }
      cells.push(`${row.total_present || 0} / ${row.total_days}`);
      return cells;
    });

    const csv = [header, ...rows].map((r) => r.map(escapeCsvField).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-${monthLabel}-${year}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => {
    setImportMessage(null);
    fileInputRef.current?.click();
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setImporting(true);
      setImportMessage(null);
      const text = await file.text();
      const rows = parseCsv(text);
      if (rows.length < 2) throw new Error(t('attendance.csvEmpty'));

      const header = rows[0];
      const empIdIdx = header.findIndex((h) => h.trim().toLowerCase() === 'employee_id');
      if (empIdIdx === -1) throw new Error(t('attendance.csvMissingEmployeeId'));

      const dayCols = [];
      header.forEach((h, idx) => {
        const m = h.trim().match(/^(\d{1,2})\b/);
        if (m) {
          const dayNum = parseInt(m[1], 10);
          if (dayNum >= 1 && dayNum <= 31) dayCols.push({ idx, day: dayNum });
        }
      });
      if (dayCols.length === 0) throw new Error(t('attendance.csvNoDayColumns'));

      const records = [];
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const empId = parseInt(row[empIdIdx], 10);
        if (!empId) continue;
        dayCols.forEach(({ idx, day }) => {
          const label = (row[idx] || '').trim();
          if (!label || label === '-') return;
          const mapped = labelToStatus[label];
          if (!mapped) return;
          const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          records.push({ employee_id: empId, date, ...mapped });
        });
      }

      if (records.length === 0) throw new Error(t('attendance.csvNoEntries'));

      const res = await hrService.importAttendance(records);
      setImportMessage({ type: 'success', text: t('attendance.importedCount', { count: res.data?.count ?? records.length }) });
      await fetchAttendance();
    } catch (err) {
      setImportMessage({ type: 'error', text: getErrorMessage(err, { action: 'update', entity: 'attendance', fallback: t('attendance.failedToImport') }) });
    } finally {
      setImporting(false);
    }
  };

  const headerEmployeeOptions = useMemo(() => {
    const opts = [{ value: '', label: t('status.all') }];
    allEmployees.forEach((e) => opts.push({
      value: String(e.id),
      label: e.name,
      profile_picture: e.profile_picture || null,
      email: e.email || null,
    }));
    return opts;
  }, [allEmployees]);

  usePageTitle(viewMode === 'my-time' ? t('attendance.myTime') : t('attendance.title'));

  // The My Time tab is self-loading (and may render before/without the admin attendance
  // fetch), so the attendance loading/error gates must never block it.
  if (viewMode !== 'my-time' && loading && attendance.length === 0) return <LoadingState message={t('attendance.loading')} />;
  if (viewMode !== 'my-time' && error && attendance.length === 0) return <ErrorState message={error} onRetry={fetchAttendance} />;

  const renderHeaderEmployeeOption = (opt) => {
    if (opt.value === '') return <span className="truncate">{opt.label}</span>;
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

  return (
    <div className={viewMode === 'person' || viewMode === 'group' ? 'flex min-h-0 flex-1 flex-col' : ''}>
      {/* Labeled view tabs + Settings gear */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-nowrap items-center justify-between gap-3 px-4">
          <ViewTabBar active={viewMode} onChange={setViewMode} tabs={tabs} />
          {viewMode !== 'my-time' ? (
            <button
              type="button"
              onClick={() => navigate(`${ROUTES.SETTINGS}?tab=hr_portal&sub=attendance`)}
              aria-label={t('attendance.settings')}
              title={t('attendance.settings')}
              className="my-2 inline-flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-200"
            >
              {SETTINGS_ICON}
            </button>
          ) : null}
        </div>
      </div>

      {importMessage ? (
        <div className={`mb-3 rounded-lg border px-4 py-2 text-sm ${
          importMessage.type === 'success'
            ? 'border-green-200 bg-green-50 text-green-700'
            : 'border-red-200 bg-red-50 text-red-700'
        }`}>
          {importMessage.text}
        </div>
      ) : null}

      {/* Summary: org "today at a glance" (relocated from the former My Attendance tab). */}
      {viewMode === 'list' && todayCounts ? (
        <div className="mb-4"><TodayStrip counts={todayCounts} /></div>
      ) : null}

      {viewMode === 'my-time' ? (
        <MyTimePanel />
      ) : (
      <div className={`bg-white rounded-xl border border-slate-200 overflow-visible ${viewMode === 'person' || viewMode === 'group' ? 'flex min-h-0 flex-1 flex-col' : ''}`}>
        {/* Unified toolbar: labeled filters (left) + actions (right) */}
        <div className="border-b border-slate-200 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {viewMode === 'group' ? (
                <>
                  <Field label={t('status.date')}>
                    <input
                      id="att-loc-date"
                      type="date"
                      value={locationDate}
                      onChange={(e) => setLocationDate(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                    />
                  </Field>
                  <LabeledFilterDropdown icon={HEADER_USER_ICON} label={t('status.employee')} value={employeeFilter} options={headerEmployeeOptions} onChange={setEmployeeFilter} minWidth={170} searchable renderOption={renderHeaderEmployeeOption} />
                  <Field label={t('status.department')}>
                    <Select id="att-loc-dept" value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)} options={departmentOptionsAllStringIds} className="w-40" />
                  </Field>
                  <Field label={t('status.statusLabel')}>
                    <Select id="att-loc-late" value={lateFilter} onChange={(e) => setLateFilter(e.target.value)} options={[{ value: '', label: t('status.all') }, { value: 'late', label: t('attendance.lateOnly') }, { value: 'on_time', label: t('attendance.onTime') }]} className="w-36" />
                  </Field>
                </>
              ) : viewMode === 'time' ? (
                <>
                  <LabeledFilterDropdown icon={HEADER_USER_ICON} label={t('status.employee')} value={employeeFilter} options={headerEmployeeOptions} onChange={setEmployeeFilter} minWidth={170} searchable renderOption={renderHeaderEmployeeOption} />
                  <Field label={t('status.department')}>
                    <Select id="att-dept-filter" value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)} options={departmentOptionsAllStringIds} className="w-40" />
                  </Field>
                  <Field label={t('status.designation')}>
                    <Select id="att-desig-filter" value={designationFilter} onChange={(e) => setDesignationFilter(e.target.value)} options={designationOptionsAllStringIds} className="w-44" />
                  </Field>
                  <Field label={t('attendance.month')}>
                    <Select id="att-month" value={month} onChange={(e) => setMonth(e.target.value)} options={months} className="w-36" />
                  </Field>
                  <Field label={t('attendance.year')}>
                    <Select id="att-year" value={year} onChange={(e) => setYear(e.target.value)} options={yearOptions} className="w-28" />
                  </Field>
                </>
              ) : viewMode === 'person' ? (
                <>
                  <Field label={t('status.employee')}>
                    <div ref={empDropdownRef} className="relative w-64">
                      <button
                        type="button"
                        onClick={() => setEmpDropdownOpen((o) => !o)}
                        aria-haspopup="listbox"
                        aria-expanded={empDropdownOpen}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-900 hover:border-slate-300 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                      >
                        {personEmployee ? (
                          <span className="flex min-w-0 items-center gap-2">
                            <UserAvatar user={{ name: personEmployee.employee?.name, avatar_url: personEmployee.employee?.profile_picture }} size={24} className="flex-shrink-0" />
                            <span className="truncate">{personEmployee.employee.name}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">{t('attendance.noEmployees')}</span>
                        )}
                        <svg className={`h-3.5 w-3.5 flex-shrink-0 text-slate-400 transition-transform ${empDropdownOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {empDropdownOpen ? (
                        <div role="listbox" className="absolute start-0 end-0 top-full z-40 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                          {attendance.length === 0 ? (
                            <div className="px-3 py-2 text-xs text-slate-400">{t('attendance.noEmployees')}</div>
                          ) : attendance.map((a) => {
                            const isActive = String(a.employee.id) === String(selectedEmployeeId);
                            return (
                              <button
                                key={a.employee.id}
                                type="button"
                                role="option"
                                aria-selected={isActive}
                                onClick={() => { setSelectedEmployeeId(String(a.employee.id)); setEmpDropdownOpen(false); }}
                                className={`flex w-full items-center gap-2 px-3 py-2 text-start text-sm transition-colors hover:bg-slate-50 ${isActive ? 'bg-primary-50 text-primary-700' : 'text-slate-700'}`}
                              >
                                <UserAvatar user={{ name: a.employee?.name, avatar_url: a.employee?.profile_picture }} size={28} className="flex-shrink-0" />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-medium">{a.employee.name}</span>
                                  {a.employee.designation ? (
                                    <span className="block truncate text-[11px] text-slate-500">{a.employee.designation}</span>
                                  ) : null}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  </Field>
                  <Field label={t('attendance.month')}>
                    <Select id="att-month" value={month} onChange={(e) => setMonth(e.target.value)} options={months} className="w-36" />
                  </Field>
                  <Field label={t('attendance.year')}>
                    <Select id="att-year" value={year} onChange={(e) => setYear(e.target.value)} options={yearOptions} className="w-28" />
                  </Field>
                </>
              ) : (
                <>
                  <Field label={t('status.department')}>
                    <Select id="att-dept" value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)} options={departmentOptionsAllDepartments} className="w-44" />
                  </Field>
                  <LabeledFilterDropdown icon={HEADER_USER_ICON} label={t('status.employee')} value={employeeFilter} options={headerEmployeeOptions} onChange={setEmployeeFilter} minWidth={170} searchable renderOption={renderHeaderEmployeeOption} />
                  <Field label={t('attendance.month')}>
                    <Select id="att-month" value={month} onChange={(e) => setMonth(e.target.value)} options={months} className="w-36" />
                  </Field>
                  <Field label={t('attendance.year')}>
                    <Select id="att-year" value={year} onChange={(e) => setYear(e.target.value)} options={yearOptions} className="w-28" />
                  </Field>
                </>
              )}
            </div>
            <div className="ms-auto flex flex-wrap items-center gap-2">
              <Tooltip title={t('attendance.import')} description={t('attendance.importDescription')}>
                <button
                  type="button"
                  onClick={handleImportClick}
                  disabled={importing}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v12m0 0 4-4m-4 4-4-4M4 20h16" />
                  </svg>
                  {importing ? t('attendance.importing') : t('attendance.import')}
                </button>
              </Tooltip>
              <Tooltip title={tc('actions.export')} description={t('attendance.exportDescription')}>
                <button
                  type="button"
                  onClick={handleExport}
                  disabled={attendance.length === 0}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-primary-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 20V8m0 0-4 4m4-4 4 4M4 4h16" />
                  </svg>
                  {tc('actions.export')}
                </button>
              </Tooltip>
              <Tooltip title={t('attendance.markAttendance')} description={t('attendance.markDescription')}>
                <span className="inline-flex">
                  <Button onClick={() => setMarkOpen(true)}>{t('attendance.markAttendance')}</Button>
                </span>
              </Tooltip>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleImportFile}
              />
            </div>
          </div>
        </div>

        {viewMode === 'group' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
              <svg className="h-4 w-4 text-slate-900" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-6.268-7-11a7 7 0 1 1 14 0c0 4.732-7 11-7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              <h3 className="text-base font-semibold text-slate-900">{t('attendance.byLocationTitle')}</h3>
              {locationRows.length > 0 ? (
                <span className="ms-2 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700">
                  {t('attendance.checkInsCount', { count: locationRows.length })}
                </span>
              ) : null}
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              {locationRows.length === 0 ? (
                <p className="px-4 py-12 text-center text-sm text-slate-400">
                  {t('attendance.noCheckInsOnDate')}
                </p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-start text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">{t('status.employee')}</th>
                      <th className="px-4 py-2.5">{t('attendance.inLabel')}</th>
                      <th className="px-4 py-2.5">{t('attendance.checkInLocation')}</th>
                      <th className="px-4 py-2.5">{t('attendance.outLabel')}</th>
                      <th className="px-4 py-2.5">{t('attendance.checkOutLocation')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {locationRows.map(({ employee, rec }) => (
                      <tr key={employee.id} className="align-top hover:bg-slate-50/60">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{employee.name}</div>
                          {rec.is_late ? (
                            <span className="text-[11px] font-medium text-amber-600">{t('status.late')}</span>
                          ) : (
                            <span className="text-[11px] text-slate-400">{t('attendance.onTime')}</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700">
                          {rec.clock_in ? rec.clock_in.slice(0, 5) : '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          <span className="flex items-start gap-1.5">
                            <svg className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-6.268-7-11a7 7 0 1 1 14 0c0 4.732-7 11-7 11z" />
                              <circle cx="12" cy="10" r="2.5" />
                            </svg>
                            <span>
                              {formatLocation(rec.clock_in_location, rec.clock_in_lat, rec.clock_in_lng)}
                              {rec.working_from_in ? (
                                <span className="ms-1 text-[11px] text-slate-400">({rec.working_from_in})</span>
                              ) : null}
                            </span>
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700">
                          {rec.clock_out ? rec.clock_out.slice(0, 5) : '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatLocation(rec.clock_out_location, rec.clock_out_lat, rec.clock_out_lng)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        ) : viewMode === 'time' ? (
          <>
            {/* Note / Legend */}
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span className="font-semibold text-slate-500">{t('attendance.note')}</span>
                <span className="flex items-center gap-1.5"><span className="text-yellow-500 text-base leading-none">★</span><span>→ {t('status.holiday')}</span></span>
                <span className="text-slate-300">|</span>
                <span className="flex items-center gap-1.5"><span className="text-red-500 text-base leading-none">📅</span><span>→ {t('status.dayOff')}</span></span>
                <span className="text-slate-300">|</span>
                <span className="flex items-center gap-1.5"><span className="text-slate-500 text-base leading-none">✕</span><span>→ {t('status.absent')}</span></span>
              </div>
            </div>

            {/* Hour grid */}
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-2 sm:px-4 py-2 text-start text-xs font-semibold text-slate-500 uppercase tracking-wider min-w-[160px] sm:min-w-[220px] sticky start-0 bg-slate-50 z-10">{t('status.employee')}</th>
                    {Array.from({ length: daysInMonth }, (_, i) => (
                      <th key={i + 1} className="px-1 py-2 text-center text-xs font-semibold text-slate-500 min-w-[40px]">{i + 1}</th>
                    ))}
                    <th className="px-3 py-2 text-end text-xs font-semibold text-slate-500 uppercase sticky end-0 bg-slate-50 z-10">{t('status.total')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendance.length === 0 ? (
                    <tr><td colSpan={daysInMonth + 2} className="py-12 text-center text-sm text-slate-500">{t('attendance.noData')}</td></tr>
                  ) : attendance.map((row) => {
                    const records = row.records || [];
                    const todayStart = new Date();
                    todayStart.setHours(0, 0, 0, 0);
                    let totalMinutes = 0;
                    const isMe = currentUser?.email && row.employee.email && currentUser.email === row.employee.email;

                    return (
                      <tr key={row.employee.id} className="hover:bg-slate-50/30">
                        <td className="px-2 sm:px-4 py-2 sticky start-0 bg-white z-10">
                          <div className="flex items-center gap-2">
                            <UserAvatar user={{ name: row.employee?.name, avatar_url: row.employee?.profile_picture }} size={32} className="flex-shrink-0" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium text-slate-900 truncate max-w-[96px] sm:max-w-[140px]">{row.employee.name}</span>
                                {isMe ? (
                                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-white">{t('attendance.itsYou')}</span>
                                ) : null}
                              </div>
                              <div className="text-[10px] text-slate-500 truncate max-w-[120px] sm:max-w-[180px]">{row.employee.designation || '-'}</div>
                            </div>
                          </div>
                        </td>
                        {Array.from({ length: daysInMonth }, (_, i) => {
                          const d = i + 1;
                          const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                          const rec = records.find((r) => r.date === dateStr);
                          const cellDate = new Date(parseInt(year), parseInt(month) - 1, d);
                          cellDate.setHours(0, 0, 0, 0);
                          const isFuture = cellDate > todayStart;

                          let content;
                          if (rec) {
                            if (rec.status === 'holiday') {
                              content = <span className="text-yellow-500">★</span>;
                            } else if (rec.status === 'day_off') {
                              content = <span className="text-red-500">📅</span>;
                            } else if (rec.clock_in && rec.clock_out) {
                              const mins = minutesBetween(rec.clock_in, rec.clock_out);
                              totalMinutes += mins;
                              const h = Math.floor(mins / 60);
                              const m = mins % 60;
                              content = <span className="text-primary-600 font-medium">{`${h}:${String(m).padStart(2, '0')}`}</span>;
                            } else if (rec.status === 'absent' || rec.status === 'on_leave') {
                              content = <span className="text-slate-400">✕</span>;
                            } else {
                              content = <span className="text-slate-400">-</span>;
                            }
                          } else if (isFuture) {
                            content = <span className="text-slate-300">-</span>;
                          } else {
                            content = <span className="text-slate-400">✕</span>;
                          }
                          return (
                            <td key={d} className="px-1 py-2 text-center text-xs">
                              {content}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 text-end text-xs font-medium text-slate-700 sticky end-0 bg-white z-10">
                          {formatHoursLong(totalMinutes)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : viewMode === 'person' ? (
          <>
            {/* Summary cards */}
            <div className="p-4 border-b border-slate-100">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: t('attendance.workingDays'), value: personStats?.working ?? 0 },
                  { label: t('attendance.daysPresent'), value: personStats?.present ?? 0 },
                  { label: t('status.late'), value: personStats?.late ?? 0 },
                  { label: t('status.halfDay'), value: personStats?.half ?? 0 },
                  { label: t('status.absent'), value: personStats?.absent ?? 0 },
                  { label: t('attendance.holidaysLabel'), value: personStats?.holidays ?? 0 },
                ].map((c) => (
                  <div key={c.label} className="flex items-start justify-between rounded-lg border border-slate-200 bg-white p-3">
                    <div>
                      <p className="text-xs font-medium text-slate-500">{c.label}</p>
                      <p className="mt-1 text-lg font-semibold text-green-600">{c.value}</p>
                    </div>
                    <svg className="h-4 w-4 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <rect x="3" y="4" width="18" height="17" rx="2" />
                      <path strokeLinecap="round" d="M3 9h18M8 2v4M16 2v4" />
                    </svg>
                  </div>
                ))}
              </div>
            </div>

            {/* Detail table */}
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="min-w-full">
                <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_rgb(226_232_240)]">
                  <tr>
                    <th className="px-4 py-2 text-start text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('status.date')}</th>
                    <th className="px-4 py-2 text-start text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('status.statusLabel')}</th>
                    <th className="px-4 py-2 text-start text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('attendance.clockIn')}</th>
                    <th className="px-4 py-2 text-start text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('attendance.clockOut')}</th>
                    <th className="px-4 py-2 text-start text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('status.total')}</th>
                    <th className="px-4 py-2 text-start text-xs font-semibold text-slate-500 uppercase tracking-wider">{t('attendance.others')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!personEmployee ? (
                    <tr><td colSpan={6} className="py-12 text-center text-sm text-slate-500">{t('attendance.noEmployeeSelected')}</td></tr>
                  ) : personRows.length === 0 ? (
                    <tr><td colSpan={6} className="py-12 text-center text-sm text-slate-500">{t('attendance.noDataForPeriod')}</td></tr>
                  ) : (
                    personRows.map((row) => {
                      const rec = row.record;
                      const clockIn = rec ? formatTime12(rec.clock_in) : null;
                      const clockOut = rec ? formatTime12(rec.clock_out) : null;
                      const total = rec ? formatDuration(rec.clock_in, rec.clock_out) : null;
                      const isPresentish = rec && (rec.status === 'present' || rec.is_half_day || rec.is_late);
                      return (
                        <tr key={row.day} className="hover:bg-slate-50/50">
                          <td className="px-4 py-3 align-top">
                            <div className="text-sm font-medium text-slate-900">{row.dateText}</div>
                            <span className="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">{row.dayName}</span>
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${PERSON_STATUS_BADGES[row.statusKey] || 'bg-slate-100 text-slate-700'}`}>
                              {statusLabel(row.statusKey)}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top text-sm text-slate-700">
                            {clockIn ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <span>{clockIn}</span>
                                {rec.is_late ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600">
                                    <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /></svg>
                                    {t('status.late')}
                                  </span>
                                ) : null}
                                {rec.clock_in_location ? (
                                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                                    <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-6.268-7-11a7 7 0 1 1 14 0c0 4.732-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
                                    {rec.clock_in_location}{rec.working_from_in ? ` (${rec.working_from_in})` : ''}
                                  </span>
                                ) : null}
                              </div>
                            ) : <span className="text-slate-400">-</span>}
                          </td>
                          <td className="px-4 py-3 align-top text-sm text-slate-700">
                            {clockOut || <span className="text-slate-400">-</span>}
                          </td>
                          <td className="px-4 py-3 align-top text-sm text-slate-700">
                            {total || <span className="text-slate-400">-</span>}
                          </td>
                          <td className="px-4 py-3 align-top">
                            {isPresentish ? (
                              <Tooltip title={t('attendance.details')} description={t('attendance.detailsDescription')}>
                                <button
                                  type="button"
                                  onClick={() => setDetailsRow(row)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m21 21-4.3-4.3" /></svg>
                                  {t('attendance.details')}
                                </button>
                              </Tooltip>
                            ) : <span className="text-slate-400">-</span>}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <Modal
              isOpen={!!detailsRow}
              onClose={() => setDetailsRow(null)}
              title={t('attendance.details')}
            >
              {detailsRow && personEmployee ? (
                <div className="space-y-4">
                  {/* Employee header card */}
                  <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
                    <UserAvatar user={{ name: personEmployee.employee?.name, avatar_url: personEmployee.employee?.profile_picture }} size={48} className="flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{personEmployee.employee.name}</p>
                      <p className="truncate text-xs text-slate-500">{personEmployee.employee.designation || '-'}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {/* Left: Date + Clock In / Out + duration ring */}
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <h4 className="mb-3 text-sm font-semibold text-slate-900">
                        {t('status.date')} - {detailsRow.dateText} ({detailsRow.dayName})
                      </h4>

                      <div className="rounded-md border border-slate-200 p-3">
                        <p className="text-xs font-medium text-slate-500">{t('attendance.clockIn')}</p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">{formatTime12(detailsRow.record?.clock_in) || '-'}</p>
                      </div>

                      <div className="my-4 flex justify-center">
                        <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-primary-500 text-sm font-semibold text-slate-900">
                          {formatDuration(detailsRow.record?.clock_in, detailsRow.record?.clock_out) || '—'}
                        </div>
                      </div>

                      <div className="rounded-md border border-slate-200 p-3">
                        <p className="text-xs font-medium text-slate-500">{t('attendance.clockOut')}</p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">{formatTime12(detailsRow.record?.clock_out) || '-'}</p>
                      </div>
                    </div>

                    {/* Right: Activity timeline */}
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-slate-900">{t('attendance.activity')}</h4>
                        <button
                          type="button"
                          className="rounded-md bg-green-500 px-3 py-1 text-xs font-semibold text-white hover:bg-green-600"
                        >
                          {tc('actions.add')}
                        </button>
                      </div>

                      <ol className="relative space-y-5 border-s border-slate-200 ps-4">
                        {detailsRow.record?.clock_in ? (
                          <li className="relative">
                            <span className="absolute -start-[1.35rem] top-1 h-3 w-3 rounded-full border-2 border-primary-500 bg-white" />
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium text-slate-900">{t('attendance.clockIn')}</p>
                              <span className="rounded-md bg-primary-50 px-2 py-0.5 text-[10px] font-semibold text-primary-700">{t('attendance.generalShift')}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 7v5l3 2" /></svg>
                                {detailsRow.dateText} {formatTime12(detailsRow.record.clock_in)}
                              </span>
                              {detailsRow.record.clock_in_location ? (
                                <span className="inline-flex items-center gap-1">
                                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-6.268-7-11a7 7 0 1 1 14 0c0 4.732-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
                                  {detailsRow.record.clock_in_location}
                                </span>
                              ) : null}
                              {detailsRow.record.is_late ? (
                                <span className="inline-flex items-center gap-1 font-medium text-amber-600">
                                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /></svg>
                                  {t('status.late')}
                                </span>
                              ) : null}
                            </div>
                          </li>
                        ) : null}

                        {detailsRow.record?.clock_out ? (
                          <li className="relative">
                            <span className="absolute -start-[1.35rem] top-1 h-3 w-3 rounded-full border-2 border-primary-500 bg-white" />
                            <p className="text-sm font-medium text-slate-900">{t('attendance.clockOut')}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 7v5l3 2" /></svg>
                                {detailsRow.dateText} {formatTime12(detailsRow.record.clock_out)}
                              </span>
                              {detailsRow.record.clock_out_location || detailsRow.record.clock_in_location ? (
                                <span className="inline-flex items-center gap-1">
                                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-7-6.268-7-11a7 7 0 1 1 14 0c0 4.732-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
                                  {detailsRow.record.clock_out_location || detailsRow.record.clock_in_location}
                                </span>
                              ) : null}
                            </div>
                          </li>
                        ) : null}

                        {!detailsRow.record?.clock_in && !detailsRow.record?.clock_out ? (
                          <li className="text-xs text-slate-400">{t('attendance.noActivity')}</li>
                        ) : null}
                      </ol>
                    </div>
                  </div>
                </div>
              ) : null}
            </Modal>
          </>
        ) : (
        <>
        {/* Legend */}
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {Object.entries(statusSymbols).map(([key, val]) => (
              <span key={key} className="flex items-center gap-1.5">
                <span className={`text-base ${val.color}`}>{val.icon}</span>
                <span className="text-slate-600">{statusLabel(key)}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Grid — full month table (tablet and up) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-2 text-start text-xs font-semibold text-slate-500 uppercase tracking-wider min-w-[140px] sm:min-w-[200px] sticky start-0 bg-slate-50 z-10">{t('status.employee')}</th>
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const dayNum = i + 1;
                  const info = getDayInfo(dayNum);
                  return (
                    <th key={dayNum} className={`px-1 py-2 text-center text-xs min-w-[36px] ${info.isWeekend ? 'bg-red-50/50' : ''}`}>
                      <div className="font-bold text-slate-700">{dayNum}</div>
                      <div className={`text-[10px] ${info.isWeekend ? 'text-red-400' : 'text-slate-400'}`}>{info.name}</div>
                    </th>
                  );
                })}
                <th className="px-3 py-2 text-center text-xs font-semibold text-slate-500 uppercase sticky end-0 bg-slate-50 z-10">{t('status.total')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attendance.length === 0 ? (
                <tr><td colSpan={daysInMonth + 2} className="py-12 text-center text-sm text-slate-500">{t('attendance.noData')}</td></tr>
              ) : (
                attendance.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-slate-50/30">
                    <td className="px-4 py-2 sticky start-0 bg-white z-10">
                      <div className="flex items-center gap-2">
                        <UserAvatar user={{ name: row.employee?.name, avatar_url: row.employee?.profile_picture }} size={28} className="flex-shrink-0" />
                        <div>
                          <div className="text-xs font-medium text-slate-900 truncate max-w-[140px]">{row.employee.name}</div>
                          <div className="text-[10px] text-slate-500 truncate max-w-[140px]">{row.employee.designation || '-'}</div>
                        </div>
                      </div>
                    </td>
                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const dayNum = i + 1;
                      const status = getStatusForDay(row.records, dayNum);
                      const info = getDayInfo(dayNum);
                      const sym = status ? statusSymbols[status] : null;
                      return (
                        <td key={dayNum} className={`px-1 py-2 text-center ${info.isWeekend ? 'bg-red-50/30' : ''}`}>
                          {sym ? (
                            <span className={`text-sm ${sym.color}`} title={statusLabel(status)}>{sym.icon}</span>
                          ) : (
                            <span className="text-slate-300 text-xs">-</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-center text-xs font-medium text-slate-700 sticky end-0 bg-white z-10">
                      {row.total_present || 0} / {row.total_days}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Grid — per-employee cards (phone) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {attendance.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">{t('attendance.noData')}</p>
          ) : (
            attendance.map((row) => (
              <div key={row.employee.id} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <UserAvatar user={{ name: row.employee?.name, avatar_url: row.employee?.profile_picture }} size={32} className="flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-slate-900">{row.employee.name}</div>
                    <div className="truncate text-xs text-slate-500">{row.employee.designation || '-'}</div>
                  </div>
                  <span className="flex-shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {row.total_present || 0} / {row.total_days}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {Array.from({ length: daysInMonth }, (_, i) => {
                    const dayNum = i + 1;
                    const status = getStatusForDay(row.records, dayNum);
                    const info = getDayInfo(dayNum);
                    const sym = status ? statusSymbols[status] : null;
                    return (
                      <span
                        key={dayNum}
                        title={sym ? `${dayNum} · ${statusLabel(status)}` : String(dayNum)}
                        className={`flex h-9 w-9 flex-col items-center justify-center rounded-md border leading-none ${info.isWeekend ? 'border-red-100 bg-red-50/40' : 'border-slate-200 bg-white'}`}
                      >
                        <span className="text-[10px] text-slate-400">{dayNum}</span>
                        {sym
                          ? <span className={`mt-0.5 text-xs ${sym.color}`}>{sym.icon}</span>
                          : <span className="mt-0.5 text-xs text-slate-300">-</span>}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
        </>
        )}
      </div>
      )}

      <Modal
        isOpen={markOpen}
        onClose={() => setMarkOpen(false)}
        title={t('attendance.markAttendance')}
        placement="right"
        size="xl"
      >
        <MarkAttendanceForm
          embedded
          onCancel={() => setMarkOpen(false)}
          onSuccess={() => { setMarkOpen(false); fetchAttendance(); }}
        />
      </Modal>
    </div>
  );
}
