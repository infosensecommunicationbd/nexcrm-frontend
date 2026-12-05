import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RecordsView, Button, Input, Select, Badge, Modal, Textarea, Checkbox } from '../../../components';
import ConfirmDialog, { useConfirm } from '../../../components/ui/ConfirmDialog';
import Tooltip from '../../../components/ui/Tooltip';
import UserAvatar from '../../../components/ui/UserAvatar';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { ROUTES } from '../../../constants/routes';
import { formatDate } from '../../../utils/formatters';
import { useToast } from '../../../components/ui/Toast';
import { computeDurationRange } from '../../../components/records/DurationFilterDropdown';
import {
  LEAVE_STATUS_OPTIONS,
  LEAVE_STATUS_BADGE_COLOR,
} from '../../../constants/crmOptions';
import hrService from '../../../services/hrService';
import useAuth from '../../../hooks/useAuth';
import LeaveCalendar from './LeaveCalendar';
import LeaveDurationFields from '../../../components/hr/LeaveDurationFields';
import LeaveApprover from '../../../components/hr/LeaveApprover';
import { createdLeaveIds, leaveDateErrors, leaveDatePayload, leaveSystemFieldValues } from '../../../utils/leaveDates';
import { runWithLeaveForce } from '../../../utils/leaveForce';
import {
  LEAVE_ATTACHMENT_ACCEPT, LEAVE_ATTACHMENT_MAX_MB, leaveAttachmentError, leaveAttachmentFilename,
} from '../../../utils/leaveAttachment';
import { fetchAllPages } from '../../../utils/exportCsv';
import DynamicFormFields from '../../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../../components/custom-fields/useSystemFieldConfig';
import useDebouncedValue from '../../../hooks/useDebouncedValue';
import usePagePermissions from '../../../hooks/usePagePermissions';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';

function countryToFlag(country) {
  if (!country) return null;
  const trimmed = String(country).trim();
  if (trimmed.length !== 2) return null;
  const codePoints = trimmed.toUpperCase().split('').map((c) => 127397 + c.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
}

function formatLastLogin(iso) {
  if (!iso) return i18n.t('hrTime:leave.never');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return i18n.t('hrTime:leave.never');
  const day = String(d.getDate()).padStart(2, '0');
  const month = new Intl.DateTimeFormat(i18n.language, { month: 'short' }).format(d);
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours < 12 ? 'am' : 'pm';
  hours = hours % 12 === 0 ? 12 : hours % 12;
  return `${day}/${month}/${year} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
}

const LEAVE_VIEW_BUTTONS = [
  {
    id: 'list',
    labelKey: 'leave.listView',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    ),
  },
  {
    id: 'calendar',
    labelKey: 'leave.calendarView',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 9h18M8 3v4M16 3v4" />
      </svg>
    ),
  },
  {
    id: 'member',
    labelKey: 'leave.memberView',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <circle cx="12" cy="8" r="4" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 21c0-4.418 3.582-8 8-8s8 3.582 8 8" />
      </svg>
    ),
  },
  {
    id: 'settings',
    labelKey: 'leave.settings',
    icon: (
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <circle cx="12" cy="12" r="3" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09c0 .68.4 1.3 1.03 1.56a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.25.63.87 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09c-.68 0-1.3.4-1.51 1.03z" />
      </svg>
    ),
  },
];

const initialForm = {
  employee_id: '',
  leave_type: '',
  status: 'pending',
  duration_type: 'full_day',
  start_date: '',
  end_date: '',
  dates: [],
  reason: '',
  attachment: null,
  custom_fields: {},
};

export default function LeaveList() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const leaveStatusLabel = (v) => t(`status.${v}`);
  const leaveStatusOptions = LEAVE_STATUS_OPTIONS.map((o) => ({ ...o, label: leaveStatusLabel(o.value) }));
  const leaveDurationLabel = (v) => t(`status.${({ full_day: 'fullDay', multiple: 'multipleDays', first_half: 'firstHalf', second_half: 'secondHalf', specific_days: 'specificDays' })[v] || v}`);
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const [leaveViewMode, setLeaveViewMode] = useState('list');
  const [leaves, setLeaves] = useState([]);
  // Whole-dataset status counts for the metric cards (not just this page).
  const [summary, setSummary] = useState(null);
  // The calendar fetches its own leave for the visible range (pending +
  // approved only), independent of the list's page and filters.
  const [calendarLeaves, setCalendarLeaves] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ status: '', leave_type: '', duration: '', date_from: '', date_to: '' });
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 25, total: 0 });
  const [selectedRows, setSelectedRows] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [newType, setNewType] = useState({ name: '', is_paid: true });
  const [myQuotas, setMyQuotas] = useState([]);
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const sys = useSystemFieldConfig('leave_request', ['employee_id', 'leave_type', 'duration_type', 'start_date', 'reason']);
  // Hide what the role can't do (approve/reject needs edit or create on HR → Leaves).
  const { canCreate, canEdit, canDelete } = usePagePermissions('hr-leaves');
  const canApprove = canEdit || canCreate;

  const fetchLeaveTypes = useCallback(async () => {
    try {
      const res = await hrService.getLeaveTypes({ active: 1 });
      setLeaveTypes(res.data?.items || []);
    } catch (e) {
      console.error('Failed to load leave types', e);
    }
  }, []);

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const fetchLeaves = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const params = { page, per_page: perPage, sort_by: sortBy, sort_order: sortOrder };
      if (debouncedSearch) params.search = debouncedSearch;
      if (filterValues.status) params.status = filterValues.status;
      if (filterValues.leave_type) params.leave_type = filterValues.leave_type;
      const durationRange = filterValues.duration ? computeDurationRange(filterValues.duration) : null;
      const dateFrom = durationRange?.from || filterValues.date_from;
      const dateTo = durationRange?.to || filterValues.date_to;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      const res = await hrService.getLeaveRequests(params);
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setLeaves(res.data?.items || []);
      setSummary(res.data?.summary || null);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'leave requests' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, filterValues, sortBy, sortOrder, pagination.per_page]);

  // Aux data (employees/leave-types for dropdowns) isn't needed for the first
  // table paint — defer to idle so the records request wins the browser's
  // initial connection slots. Every employee is loaded (paged), not just the
  // first 100, so the member picker is complete for larger orgs.
  useEffect(() => {
    const run = () => {
      fetchAllPages(hrService.getEmployees).then(setEmployees).catch((e) => { console.error('Failed to load employees', e); });
      fetchLeaveTypes();
    };
    const hasIdle = typeof window.requestIdleCallback === 'function';
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200);
    return () => { if (hasIdle) window.cancelIdleCallback(id); else clearTimeout(id); };
  }, [fetchLeaveTypes]);

  // Records fetch. fetchLeaves already debounces via debouncedSearch, so no extra
  // timer here (the old setTimeout double-debounced and could double-fire).
  useEffect(() => { fetchLeaves(1); }, [fetchLeaves]);

  // Calendar data: pending + approved leave overlapping the visible range, and
  // the holidays of every year that range touches (loaded once per year).
  const calendarRangeRef = useRef(null);
  const calendarReqRef = useRef(0);
  const holidayYearsRef = useRef(new Set());

  const fetchCalendarLeaves = useCallback(async (from, to) => {
    calendarRangeRef.current = { from, to };
    const myReq = ++calendarReqRef.current;
    try {
      const rows = await fetchAllPages(hrService.getLeaveRequests, { date_from: from, date_to: to, status: 'pending,approved' });
      if (myReq === calendarReqRef.current) setCalendarLeaves(rows);
    } catch (err) {
      if (myReq === calendarReqRef.current) toast.error(getErrorMessage(err, { action: 'load', entity: 'the leave calendar' }));
    }
  }, [toast]);

  const loadHolidayYears = useCallback(async (years) => {
    const missing = years.filter((y) => !holidayYearsRef.current.has(y));
    if (!missing.length) return;
    missing.forEach((y) => holidayYearsRef.current.add(y));
    try {
      const results = await Promise.all(missing.map((year) => hrService.getHolidays({ year, per_page: 500 })));
      const rows = results.flatMap((res) => res.data?.items || []);
      // The API lists one entry per OCCURRENCE: a recurring holiday shares its
      // id across years, so dedupe on id + date, never on id alone (that used
      // to drop every year after the first one loaded).
      const keyOf = (h) => `${h.id}|${h.date}`;
      setHolidays((prev) => {
        const seen = new Set(prev.map(keyOf));
        return [...prev, ...rows.filter((h) => !seen.has(keyOf(h)))];
      });
    } catch (e) {
      missing.forEach((y) => holidayYearsRef.current.delete(y));
      console.error('Failed to load holidays', e);
    }
  }, []);

  const handleCalendarRange = useCallback((from, to) => {
    fetchCalendarLeaves(from, to);
    const years = [];
    for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y += 1) years.push(y);
    loadHolidayYears(years);
  }, [fetchCalendarLeaves, loadHolidayYears]);

  // After any change: the list page, plus the calendar when it's on screen.
  const refreshLeaves = () => {
    fetchLeaves(pagination.current_page);
    if (leaveViewMode === 'calendar' && calendarRangeRef.current) {
      fetchCalendarLeaves(calendarRangeRef.current.from, calendarRangeRef.current.to);
    }
  };

  // Member View "Remaining Leaves" — resolve the signed-in user's HR employee
  // record, then load their leave quotas (total/used) for the current year.
  useEffect(() => {
    if (leaveViewMode !== 'member' || !currentUser?.email) return;
    const me = employees.find(
      (e) => e.email && e.email.toLowerCase() === String(currentUser.email).toLowerCase()
    );
    if (!me?.id) { setMyQuotas([]); return; }
    let active = true;
    hrService.getEmployeeLeaveQuotas(me.id, new Date().getFullYear())
      .then((res) => { if (active) setMyQuotas(res.data?.items || []); })
      .catch(() => { if (active) setMyQuotas([]); });
    return () => { active = false; };
  }, [leaveViewMode, currentUser, employees]);

  const openCreate = () => {
    setEditing(null);
    setForm(initialForm);
    setFormErrors({});
    setShowModal(true);
  };

  // Deep links into this page. ?action=create opens a blank request (Quick Add);
  // ?leave=ID opens that request's detail modal (used by leave notifications).
  // The flag is stripped after handling so a refresh/back-nav won't reopen it.
  // Member View has no form modal, so a deep link switches back to the list.
  useEffect(() => {
    const showForm = () => setLeaveViewMode((mode) => (mode === 'member' ? 'list' : mode));
    if (searchParams.get('action') === 'create') {
      if (canCreate) {
        showForm();
        openCreate();
      }
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
      return;
    }
    const leaveId = searchParams.get('leave');
    if (leaveId) {
      (async () => {
        try {
          const res = await hrService.getLeaveRequest(leaveId);
          const leave = res?.data || res;
          if (leave?.id) {
            showForm();
            openEdit(leave);
          }
        } catch (e) {
          toast.error(getErrorMessage(e, { action: 'load', entity: 'the leave request' }));
        } finally {
          const next = new URLSearchParams(searchParams);
          next.delete('leave');
          setSearchParams(next, { replace: true });
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openEdit = (leave) => {
    setEditing(leave);
    setForm({
      employee_id: leave.employee_id,
      leave_type: leave.leave_type,
      status: leave.status,
      duration_type: leave.duration_type,
      start_date: leave.start_date || '',
      end_date: leave.end_date || '',
      dates: [],
      reason: leave.reason || '',
      attachment: null,
      custom_fields: leave.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSave = async () => {
    const errs = { ...sys.missingRequired(leaveSystemFieldValues(form)), ...leaveDateErrors(form) };
    if (!form.employee_id) errs.employee_id = t('status.required');
    if (!form.leave_type) errs.leave_type = t('status.required');
    if (!form.reason.trim()) errs.reason = t('status.required');
    const fileError = leaveAttachmentError(form.attachment);
    if (fileError) errs.attachment = fileError;
    if (Object.keys(errs).length) { setFormErrors(errs); return; }

    const payload = {
      employee_id: form.employee_id,
      leave_type: form.leave_type,
      status: form.status,
      ...leaveDatePayload(form),
      reason: form.reason,
      custom_fields: form.custom_fields,
    };

    // Save first. A balance/overlap refusal can be overridden ("Save Anyway").
    setSaving(true);
    let savedIds;
    try {
      const res = await runWithLeaveForce(
        (force) => {
          const body = force ? { ...payload, force: true } : payload;
          return editing ? hrService.updateLeaveRequest(editing.id, body) : hrService.createLeaveRequest(body);
        },
        { confirm, title: t('leave.saveAnywayTitle'), confirmLabel: t('leave.saveAnyway'), rethrowOnDecline: true },
      );
      // Specific Days creates one request per run of consecutive days.
      savedIds = editing ? [editing.id] : createdLeaveIds(res);
    } catch (err) {
      setFormErrors({ reason: getErrorMessage(err, { action: 'save', entity: 'leave request' }), ...getFieldErrors(err) });
      setSaving(false);
      return;
    }

    setSaving(false);
    setShowModal(false);
    toast.success(editing
      ? t('leave.updated')
      : (savedIds.length > 1 ? t('leave.createdMany', { count: savedIds.length }) : t('leave.created')));
    refreshLeaves();

    // The leave exists now — a failed upload must not look like (or invite a
    // retry of) a failed save, which would duplicate the request.
    if (form.attachment instanceof File && savedIds.length) {
      try {
        await Promise.all(savedIds.map((id) => hrService.uploadLeaveAttachment(id, form.attachment)));
        fetchLeaves(pagination.current_page);
      } catch (err) {
        toast.error(t('leave.attachmentFailed', { message: getErrorMessage(err) }));
      }
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) { setShowDeleteModal(false); return; }
    try {
      await hrService.deleteLeaveRequest(deleteTarget.id);
      toast.success(t('leave.deleted'));
      refreshLeaves();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'leave request' }));
    } finally {
      setShowDeleteModal(false);
      setDeleteTarget(null);
    }
  };

  const handleBulkDelete = async () => {
    // selectedRows holds row IDs (RecordsView maps row.id on select).
    const ids = [...selectedRows];
    setShowBulkDeleteModal(false);
    if (ids.length === 0) return;
    const results = await Promise.allSettled(ids.map((id) => hrService.deleteLeaveRequest(id)));
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed) {
      toast.error(t('leave.bulkDeleteFailed', { failed, total: ids.length }));
    } else {
      toast.success(t('leave.deletedMany', { count: ids.length }));
    }
    setSelectedRows([]);
    refreshLeaves();
  };

  const leaveSummary = (row) => {
    const type = row.leave_type_name || row.leave_type || 'leave';
    const dates = row.end_date && row.end_date !== row.start_date
      ? `${formatDate(row.start_date)} → ${formatDate(row.end_date)}`
      : formatDate(row.start_date);
    return t('leave.requestSummary', { type, dates });
  };

  const handleApprove = async (row) => {
    const ok = await confirm({
      title: t('leave.approveTitle'),
      message: t('leave.approveMessage', { summary: `${row.employee?.name ? t('leave.employeePossessive', { name: row.employee.name }) : t('leave.thisRequest')} ${leaveSummary(row)}` }),
      confirmLabel: t('leave.approve'),
      variant: 'info',
    });
    if (!ok) return;
    try {
      const res = await runWithLeaveForce(
        (force) => hrService.approveLeaveRequest(row.id, force ? { force: true } : undefined),
        { confirm, title: t('leave.approveAnywayTitle'), confirmLabel: t('leave.approveAnyway') },
      );
      if (!res) return; // declined the override
      toast.success(t('leave.approvedToast'));
      refreshLeaves();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'leave request', fallback: t('leave.failedApprove') }));
    }
  };

  const handleReject = async (row) => {
    const ok = await confirm({
      title: t('leave.rejectTitle'),
      message: t('leave.rejectMessage', { summary: `${row.employee?.name ? t('leave.employeePossessive', { name: row.employee.name }) : t('leave.thisRequest')} ${leaveSummary(row)}` }),
      confirmLabel: t('leave.reject'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await hrService.rejectLeaveRequest(row.id);
      toast.success(t('leave.rejectedToast'));
      refreshLeaves();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: 'leave request', fallback: t('leave.failedReject') }));
    }
  };

  const downloadAttachment = async (leave) => {
    try {
      await hrService.downloadLeaveAttachment(leave.id, leaveAttachmentFilename(leave));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: 'the file' }));
    }
  };

  const handleCreateLeaveType = async () => {
    if (!newType.name.trim()) return;
    try {
      const res = await hrService.createLeaveType({ name: newType.name.trim(), is_paid: !!newType.is_paid });
      await fetchLeaveTypes();
      if (res.data?.slug) setForm((f) => ({ ...f, leave_type: res.data.slug }));
      setNewType({ name: '', is_paid: true });
      setShowTypeModal(false);
    } catch (err) {
      setNewType((t) => ({ ...t, error: getErrorMessage(err, { action: 'create', entity: 'leave type' }) }));
    }
  };

  const leaveTypeFormOptions = [
    { value: '', label: '--' },
    ...leaveTypes.map((t) => ({ value: t.slug, label: t.name })),
  ];
  const leaveTypeFilterOptions = [
    { value: '', label: t('leave.allLeaveTypes') },
    ...leaveTypes.map((t) => ({ value: t.slug, label: t.name })),
  ];

  const columns = [
    {
      key: 'employee', label: t('status.employee'),
      render: (_, row) => (
        <div className="flex items-center gap-2">
          <UserAvatar user={{ name: row.employee?.name, avatar_url: row.employee?.profile_picture }} size={32} className="flex-shrink-0" />
          <span className="text-sm font-medium text-slate-900">{row.employee?.name || '-'}</span>
        </div>
      ),
      sortable: false,
    },
    {
      key: 'start_date',
      label: t('leave.leaveDate'),
      render: (_, row) => (
        <span>
          {formatDate(row.start_date)}
          {row.end_date && row.end_date !== row.start_date ? ` → ${formatDate(row.end_date)}` : ''}
        </span>
      ),
    },
    {
      key: 'duration_type',
      label: t('leave.duration'),
      render: (val, row) => (
        <span>
          {leaveDurationLabel(val)}
          {row.days ? <span className="ms-1 text-xs text-slate-400">({row.days}d)</span> : null}
        </span>
      ),
    },
    {
      key: 'status', label: t('leave.leaveStatus'),
      render: (val) => <Badge color={LEAVE_STATUS_BADGE_COLOR[val] || 'gray'}>{leaveStatusLabel(val)}</Badge>,
    },
    {
      key: 'approver_name', label: t('leave.approvedBy'), sortable: false,
      render: (_, row) => <LeaveApprover leave={row} />,
    },
    {
      key: 'leave_type',
      label: t('leave.leaveType'),
      render: (val, row) => row.leave_type_name || val,
    },
    {
      key: 'is_paid',
      label: t('status.paid'),
      render: (val) => val
        ? <Badge color="green">{t('status.paid')}</Badge>
        : <Badge color="gray">{t('status.unpaid')}</Badge>,
      sortable: false,
    },
  ];

  const actions = [
    ...(canApprove ? [
      {
        label: t('leave.approve'),
        variant: 'success',
        onClick: handleApprove,
        hidden: (row) => row.status !== 'pending',
      },
      {
        label: t('leave.reject'),
        variant: 'danger',
        onClick: handleReject,
        hidden: (row) => row.status !== 'pending',
      },
    ] : []),
    ...(canEdit ? [{ label: tc('actions.edit'), onClick: (row) => openEdit(row) }] : []),
    ...(canDelete ? [{ label: tc('actions.delete'), variant: 'danger', onClick: (row) => { setDeleteTarget(row); setShowDeleteModal(true); } }] : []),
  ];

  const statusFilterOptions = [
    { value: '', label: t('leave.allStatus') },
    ...leaveStatusOptions,
  ];

  const filters = [
    { key: 'leave_type', label: t('leave.leaveType'), options: leaveTypeFilterOptions },
    { key: 'status', label: t('leave.leaveStatus'), options: statusFilterOptions },
    { key: 'duration', label: t('leave.duration'), type: 'duration' },
  ];

  const bulkActions = canDelete
    ? [{ label: tc('actions.delete'), variant: 'danger', onClick: () => setShowBulkDeleteModal(true) }]
    : [];

  // Counts come from the API's whole-dataset summary (search/type/date filters
  // applied, status ignored) — never from the rows on the current page.
  const metrics = [
    {
      label: t('leave.totalLeaves'),
      value: summary?.total ?? pagination.total ?? 0,
      hint: summary ? t('leave.cancelledHint', { count: summary.cancelled ?? 0 }) : undefined,
    },
    { label: t('status.pending'), value: summary?.pending ?? 0 },
    { label: t('status.approved'), value: summary?.approved ?? 0 },
    { label: t('status.rejected'), value: summary?.rejected ?? 0 },
  ];

  const boardConfig = {
    stages: leaveStatusOptions,
    stageKey: 'status',
    cardTitle: (leave) => leave.employee?.name || t('status.unknown'),
    cardSubtitle: (leave) => leave.leave_type_name || leave.leave_type,
    badgeColors: LEAVE_STATUS_BADGE_COLOR,
  };

  const availableFields = [
    { key: 'employee', label: t('status.employee') },
    { key: 'start_date', label: t('leave.leaveDate') },
    { key: 'duration_type', label: t('leave.duration') },
    { key: 'status', label: t('leave.leaveStatus') },
    { key: 'approver_name', label: t('leave.approvedBy') },
    { key: 'leave_type', label: t('leave.leaveType') },
    { key: 'is_paid', label: t('status.paid') },
    { key: 'reason', label: t('leave.reason') },
  ];

  const leaveToolbarButtons = (
    <div className="inline-flex items-center overflow-visible rounded-lg border border-slate-200 bg-white">
      {LEAVE_VIEW_BUTTONS.map((btn, idx) => {
        const isActive = leaveViewMode === btn.id;
        return (
          <div key={btn.id} className="group relative">
            <button
              type="button"
              onClick={() => {
                if (btn.id === 'settings') {
                  navigate(`${ROUTES.SETTINGS}?tab=leaves`);
                  return;
                }
                // Calendar / Member views are placeholders pending design.
                setLeaveViewMode(btn.id);
              }}
              aria-label={t(btn.labelKey)}
              aria-pressed={isActive}
              className={`flex h-9 w-10 items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-200 ${
                idx === 0 ? 'rounded-s-lg' : 'border-s border-slate-200'
              } ${idx === LEAVE_VIEW_BUTTONS.length - 1 ? 'rounded-e-lg' : ''} ${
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
  );

  if (leaveViewMode === 'member') {
    const meEmployee = currentUser?.email
      ? employees.find((e) => e.email && e.email.toLowerCase() === String(currentUser.email).toLowerCase())
      : null;
    const displayName = currentUser?.name || meEmployee?.name || '—';
    const salutation = meEmployee?.salutation ? `${meEmployee.salutation} ` : '';
    const photo = meEmployee?.profile_picture || currentUser?.avatar_url || null;
    const designation = meEmployee?.designation?.name || meEmployee?.designation || '';
    const country = meEmployee?.country || currentUser?.country || '';
    const flag = countryToFlag(country);
    const lastLogin = formatLastLogin(meEmployee?.last_login_at || currentUser?.last_login_at);

    // Remaining balance from the leave-quota endpoint (total - used per type, floored at 0).
    const quotaRows = myQuotas.map((q) => {
      const total = Number(q.total_days) || 0;
      const used = Number(q.used_days) || 0;
      const typeName = leaveTypes.find((t) => t.slug === q.leave_type)?.name || q.leave_type;
      return { id: q.id, typeName, total, used, remaining: Math.max(0, total - used) };
    });
    const remaining = quotaRows.reduce((sum, q) => sum + q.remaining, 0);

    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-6">
        <div className="flex justify-end">
          {leaveToolbarButtons}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="relative flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-100 text-lg font-semibold text-primary-700">
                {photo ? (
                  <img src={photo} alt={displayName} className="h-full w-full object-cover" />
                ) : (
                  displayName.charAt(0)?.toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="truncate text-sm font-semibold text-slate-900">
                    {salutation}{displayName}
                  </h3>
                  {flag ? <span className="text-base" title={country}>{flag}</span> : null}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="truncate">{designation || '—'}</span>
                  <span className="inline-block h-1.5 w-1.5 flex-shrink-0 rounded-full bg-green-500" aria-label={t('leave.online')} />
                </div>
                <p className="mt-1 text-xs text-slate-400">{t('leave.lastLoginAt', { date: lastLogin })}</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">{t('leave.remainingLeaves')}</p>
                <p className="mt-2 text-2xl font-semibold text-green-600">{remaining}</p>
              </div>
              <Tooltip title={t('leave.leaveBalance')} description={t('leave.leaveBalanceDescription')}>
                <button
                  type="button"
                  onClick={() => navigate(`${ROUTES.SETTINGS}?tab=leaves`)}
                  aria-label={t('leave.openBalanceDetails')}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-200"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                </button>
              </Tooltip>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-3">
            <h3 className="text-sm font-semibold text-slate-900">{t('leave.quotaTitle')}</h3>
          </div>
          {quotaRows.length === 0 ? (
            <div className="px-5 py-12">
              <div className="flex flex-col items-center justify-center text-slate-400">
                <svg className="mb-2 h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v6h6M20 20v-6h-6M5 13a8 8 0 0014 5l2 2M19 11a8 8 0 00-14-5L3 4" />
                </svg>
                <p className="text-sm">{t('leave.noDataAvailable')}</p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-start text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5">{t('leave.leaveType')}</th>
                    <th className="px-5 py-2.5 text-end">{t('status.total')}</th>
                    <th className="px-5 py-2.5 text-end">{t('leave.used')}</th>
                    <th className="px-5 py-2.5 text-end">{t('leave.remaining')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {quotaRows.map((q) => (
                    <tr key={q.id}>
                      <td className="px-5 py-2.5 text-slate-700">{q.typeName}</td>
                      <td className="px-5 py-2.5 text-end tabular-nums text-slate-700">{q.total}</td>
                      <td className="px-5 py-2.5 text-end tabular-nums text-slate-700">{q.used}</td>
                      <td className="px-5 py-2.5 text-end tabular-nums font-semibold text-green-600">{q.remaining}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // One Add/Edit form for both the list and the calendar view. Without the
  // matching permission the form opens read-only (no Save button).
  const canSave = editing ? canEdit : canCreate;
  const leaveFormModal = (
    <Modal isOpen={showModal} onClose={() => setShowModal(false)}
      placement="right"
      title={editing ? t('leave.edit') : t('leave.addNew')}
      footer={
        <div className="flex gap-2 justify-end">
          <Button variant="secondary" onClick={() => setShowModal(false)}>{canSave ? tc('actions.cancel') : tc('actions.close')}</Button>
          {canSave ? (
            <Button onClick={handleSave} disabled={saving}>{saving ? tc('actions.loading') : (editing ? t('shared.saveChanges') : t('leave.addLeave'))}</Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4">
        <Select label={`${t('leave.chooseMember')}*`} id="leave-emp" value={form.employee_id}
          onChange={(e) => setForm({ ...form, employee_id: e.target.value })} error={formErrors.employee_id}
          options={[{ value: '', label: '--' }, ...employees.map((e) => ({ value: e.id, label: e.name }))]} />
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Select label={`${t('leave.leaveType')}*`} id="leave-type" value={form.leave_type}
              onChange={(e) => setForm({ ...form, leave_type: e.target.value })} error={formErrors.leave_type}
              options={leaveTypeFormOptions} />
            <button
              type="button"
              onClick={() => setShowTypeModal(true)}
              className="mt-1 text-xs text-primary-600 hover:underline"
            >
              {t('leave.addNewType')}
            </button>
          </div>
          {sys.isVisible('status') && (
            <Select label={t('status.statusLabel')} id="leave-status" value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })} required={sys.isRequired('status')}
              options={leaveStatusOptions} />
          )}
        </div>
        {editing && ['approved', 'rejected'].includes(editing.status) && editing.approver_name ? (
          <p className="-mt-2 text-xs text-slate-500">
            {t('leave.approvedByLine', { status: editing.status === 'approved' ? t('status.approved') : t('status.rejected') })} <span className="font-medium text-slate-700">{editing.approver_name}</span>
          </p>
        ) : null}
        {/* Multiple Days always shows End Date, even when Custom Fields hides it. */}
        <LeaveDurationFields form={form} setForm={setForm} errors={formErrors} setErrors={setFormErrors} allowSpecificDays={!editing}
          idPrefix="leave" />
        <Textarea label={`${t('leave.reason')}*`} id="leave-reason" rows={3} value={form.reason}
          onChange={(e) => setForm({ ...form, reason: e.target.value })}
          placeholder={t('leave.reasonPlaceholder')} error={formErrors.reason} />
        <div>
          <label htmlFor="leave-attachment" className="block text-sm font-medium text-slate-900 mb-1">{t('leave.addFile')}</label>
          <input
            id="leave-attachment"
            type="file"
            accept={LEAVE_ATTACHMENT_ACCEPT}
            onChange={(e) => {
              const file = e.target.files?.[0] || null;
              setForm((f) => ({ ...f, attachment: file }));
              setFormErrors((errs) => ({ ...errs, attachment: leaveAttachmentError(file) || undefined }));
            }}
            className="block w-full text-sm text-slate-700 file:me-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:text-slate-700 hover:file:bg-slate-200"
          />
          {formErrors.attachment ? (
            <p className="mt-1 text-xs text-red-600">{formErrors.attachment}</p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">{t('leave.attachmentOptional', { mb: LEAVE_ATTACHMENT_MAX_MB })}</p>
          )}
          {editing?.attachment && !form.attachment && (
            <p className="mt-1 text-xs text-slate-500">
              {t('leave.current')}{' '}
              <button
                type="button"
                className="text-primary-600 underline"
                onClick={() => downloadAttachment(editing)}
              >
                {t('leave.viewFile')}
              </button>
            </p>
          )}
        </div>
        <div className="mt-6">
          <DynamicFormFields entityType="leave_request" values={form} onChange={setForm} errors={formErrors || {}} customOnly />
        </div>
      </div>
    </Modal>
  );

  const leaveTypeModal = (
    <Modal
      isOpen={showTypeModal}
      onClose={() => setShowTypeModal(false)}
      title={t('leave.addTypeTitle')}
      placement="right"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setShowTypeModal(false)}>{tc('actions.cancel')}</Button>
          <Button onClick={handleCreateLeaveType}>{tc('actions.save')}</Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Input
          label={t('leaveTypes.nameLabel')}
          id="new-leave-type-name"
          value={newType.name}
          onChange={(e) => setNewType({ ...newType, name: e.target.value })}
          placeholder={t('leave.namePlaceholderType')}
        />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <Checkbox
            checked={newType.is_paid}
            onChange={(e) => setNewType({ ...newType, is_paid: e.target.checked })}
          />
          {t('leave.paidLeave')}
        </label>
        {newType.error && <p className="text-xs text-red-600">{newType.error}</p>}
      </div>
    </Modal>
  );

  if (leaveViewMode === 'calendar') {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {canCreate ? (
            <Button onClick={openCreate}>
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              {t('leave.newLeave')}
            </Button>
          ) : <span />}
          {leaveToolbarButtons}
        </div>

        <LeaveCalendar
          leaves={calendarLeaves}
          holidays={holidays}
          onEventClick={openEdit}
          onRangeChange={handleCalendarRange}
        />

        {leaveFormModal}
        {leaveTypeModal}
        <ConfirmDialogEl />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        quickFiltersTrailingContent={leaveToolbarButtons}
        moduleLabel={t('leave.title')}
        storageKey="hr-leaves"
        primaryAction={canCreate ? { label: t('leave.addNew'), onClick: openCreate } : null}
        columns={columns}
        data={leaves}
        loading={loading}
        error={error}
        onRetry={() => fetchLeaves(pagination.current_page, pagination.per_page)}
        emptyMessage={t('leave.empty')}
        pagination={pagination}
        onPageChange={(page) => fetchLeaves(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('leave.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        quickFilters={filters}
        availableFields={availableFields}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        metrics={metrics}
        boardConfig={boardConfig}
      />

      {leaveFormModal}
      {leaveTypeModal}

      {/* Delete confirmation */}
      <ConfirmDialog
        isOpen={showDeleteModal}
        variant="danger"
        title={t('leave.deleteTitle')}
        message={t('leave.deleteMessage')}
        confirmLabel={t('shared.yesDelete')}
        cancelLabel={tc('actions.cancel')}
        onConfirm={handleDelete}
        onCancel={() => { setShowDeleteModal(false); setDeleteTarget(null); }}
      />

      {/* Bulk delete confirmation */}
      <ConfirmDialog
        isOpen={showBulkDeleteModal}
        variant="danger"
        title={t('leave.bulkDeleteTitle')}
        message={t('leave.bulkDeleteMessage', { count: selectedRows.length })}
        confirmLabel={t('shared.yesDelete')}
        cancelLabel={tc('actions.cancel')}
        onConfirm={handleBulkDelete}
        onCancel={() => setShowBulkDeleteModal(false)}
      />

      <ConfirmDialogEl />
    </div>
  );
}
