import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Checkbox from '../../components/ui/Checkbox';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Tooltip from '../../components/ui/Tooltip';
import { Spinner } from '../../components/ui/LoadingState';
import hrService from '../../services/hrService';
import incentiveService from '../../services/incentiveService';
import { useRegisterSettingsSave } from './settingsSaveContext';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { updated } from '../../constants/messages';

const SUB_TABS = [
  { key: 'attendance', labelKey: 'nav.items.attendance' },
  { key: 'time_log', labelKey: 'nav.items.timeLog' },
  { key: 'shifts', labelKey: 'nav.items.shifts' },
  { key: 'rotation', labelKey: 'nav.items.rotation' },
  { key: 'incentives', labelKey: 'nav.items.incentives' },
  { key: 'qr', labelKey: 'nav.items.qrCode' },
  { key: 'prefix', labelKey: 'nav.items.prefix' },
];

function loadState(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch { return fallback; }
}

function saveState(key, value) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

function Toggle({ checked, onChange, ariaLabel, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => { if (!disabled) onChange?.(!checked); }}
      className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-primary-300 ${
        checked ? 'bg-primary-600' : 'bg-slate-200'
      } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full border border-slate-300 bg-white shadow transition-transform ${checked ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
    </button>
  );
}

/* -------------------- Attendance Settings tab -------------------- */
const DEFAULT_ATTENDANCE = {
  allow_request_shift_change: true,
  save_clock_in_location: true,
  allow_self_clock: true,
  auto_clock_in_on_sign_in: false,
  radius_check: false,
  allow_outside_shift_hours: false,
  ip_check: false,
  monthly_report_email: false,
  week_start: 'Monday',
};

// Real, backend-backed automation toggles (stored on the organization, not
// localStorage). Defaults mirror config/hr.php on the API.
const DEFAULT_AUTOMATION = {
  attendance_auto_checkout: true,
  attendance_check_in_reminder: false,
  attendance_check_in_reminder_time: '09:00',
};

function AttendanceSettingsPanel() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [state, setState] = useState(() => loadState('hr.attendance_settings', DEFAULT_ATTENDANCE));
  const [auto, setAuto] = useState(DEFAULT_AUTOMATION);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    hrService.getAttendanceSettings()
      .then((res) => { if (active && res?.data) setAuto((a) => ({ ...a, ...res.data })); })
      .catch((e) => {
        if (active) setLoadError(getErrorMessage(e, { action: 'load', entity: 'attendance settings' }));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const toggle = (key) => setState((s) => ({ ...s, [key]: !s[key] }));
  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await hrService.updateAttendanceSettings(auto);
      saveState('hr.attendance_settings', state);
      toast.success(updated(t('hr.attendanceEntity')));
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'save', entity: 'attendance settings' }));
    } finally {
      setSaving(false);
    }
  };
  useRegisterSettingsSave(handleSave, { saving });

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
        <Spinner className="h-4 w-4" />{t('hr.loadingAttendance')}
      </div>
    );
  }

  const checkbox = (key, label, help) => (
    <label className="flex items-center gap-2 py-1.5 text-sm text-slate-700">
      <Checkbox checked={state[key]} onChange={() => toggle(key)} />
      <span>{label}</span>
      {help ? (
        <span title={help} className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-slate-300 text-[10px] font-semibold text-slate-500">?</span>
      ) : null}
    </label>
  );

  return (
    <div className="w-full space-y-3">
      {loadError ? (
        <p className="text-sm font-medium text-red-600">{loadError}</p>
      ) : null}

      {/* Browser-only preferences (no org-wide API yet) — clearly labeled. */}
      <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3.5">
        <div>
          <p className="text-sm font-semibold text-slate-800">{t('hr.optionalPreferences')}</p>
          <p className="mt-0.5 text-xs text-amber-800/80">
            {t('hr.browserOnlyNote')}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
          {checkbox('allow_request_shift_change', t('hr.allowShiftChange'))}
          {checkbox('auto_clock_in_on_sign_in', t('hr.autoClockIn'))}
          {checkbox('save_clock_in_location', t('hr.saveClockInLocation'))}
          {checkbox('radius_check', t('hr.radiusCheck'))}
          {checkbox('allow_self_clock', t('hr.allowSelfClock'))}
          {checkbox('allow_outside_shift_hours', t('hr.allowOutsideShift'))}
          {checkbox('ip_check', t('hr.ipCheck'))}
          {checkbox('monthly_report_email', t('hr.monthlyReport'), t('hr.monthlyReportHelp'))}
          <div className="sm:col-span-1">
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('hr.weekStartsFrom')}</label>
            <Select id="hr-week-start" value={state.week_start}
              onChange={(e) => setState((s) => ({ ...s, week_start: e.target.value }))}
              options={['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((d) => ({ value: d, label: t(`hr.weekday.${d.toLowerCase()}`) }))} />
          </div>
        </div>
      </div>

      {/* Attendance automation — real org-level settings */}
      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
        <div>
          <p className="text-sm font-semibold text-slate-800">{t('hr.attendanceAutomation')}</p>
          <p className="text-xs text-slate-500">{t('hr.automationNote')}</p>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-700">{t('hr.autoCheckout')}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t('hr.autoCheckoutHint')}</p>
            </div>
            <Toggle
              checked={auto.attendance_auto_checkout}
              onChange={(v) => setAuto((a) => ({ ...a, attendance_auto_checkout: v }))}
              ariaLabel={t('hr.autoCheckout')}
            />
          </div>
          <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/60 p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-700">{t('hr.checkInReminder')}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t('hr.checkInReminderHint')}</p>
            </div>
            <Toggle
              checked={auto.attendance_check_in_reminder}
              onChange={(v) => setAuto((a) => ({ ...a, attendance_check_in_reminder: v }))}
              ariaLabel={t('hr.checkInReminder')}
            />
          </div>
        </div>
        {auto.attendance_check_in_reminder ? (
          <div className="max-w-[14rem]">
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('hr.reminderTime')}</label>
            <input
              type="time"
              value={auto.attendance_check_in_reminder_time || '09:00'}
              onChange={(e) => setAuto((a) => ({ ...a, attendance_check_in_reminder_time: e.target.value }))}
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
            <p className="mt-1 text-xs text-slate-500">{t('hr.orgTimezone')}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* -------------------- Time Log Settings tab -------------------- */
const DEFAULT_TIMELOG = {
  stop_timer_on_shift_end: true,
  timelog_requires_approval: false,
  send_tracker_reminders: true,
  tracker_reminder_time: '08:00',
  send_daily_report: false,
};

function TimeLogSettingsPanel() {
  const { t } = useTranslation('settings');
  // No backend endpoint exists for these settings yet, so the controls are shown
  // read-only and gated as "coming soon" rather than faking a save to localStorage.
  const state = DEFAULT_TIMELOG;

  const row = (key, label) => (
    <div>
      <p className="mb-2 text-sm text-slate-700">{label}</p>
      <Toggle checked={state[key]} onChange={() => {}} ariaLabel={label} />
    </div>
  );

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-500">{t('hr.comingSoon')}</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pointer-events-none opacity-60">
        {row('stop_timer_on_shift_end', t('hr.stopTimerOnShiftEnd'))}
        {row('timelog_requires_approval', t('hr.timelogApproval'))}
        <div>
          {row('send_tracker_reminders', t('hr.trackerReminders'))}
        </div>
        {state.send_tracker_reminders ? (
          <div>
            <label className="mb-1 block text-sm text-slate-700">{t('hr.time')} <span className="text-red-500">*</span></label>
            <Input id="hr-tracker-time" type="time" value={state.tracker_reminder_time} readOnly onChange={() => {}} />
          </div>
        ) : <div />}
        {row('send_daily_report', t('hr.dailyReport'))}
      </div>
    </div>
  );
}

/* -------------------- Employee Shifts tab -------------------- */
const EMPTY_SHIFT = { name: '', start: '09:00', end: '17:00', half_day: '13:00', late_after: 15, max_checkins: 2, days: ['Mon','Tue','Wed','Thu','Fri'], is_default: false };
const DAY_OPTIONS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

function ShiftFormModal({ open, initial, onClose, onSave, saving = false }) {
  const { t } = useTranslation('settings');
  const [form, setForm] = useState(() => initial || EMPTY_SHIFT);
  const [nameError, setNameError] = useState('');
  useEffect(() => { setForm(initial || EMPTY_SHIFT); setNameError(''); }, [initial, open]);
  if (!open) return null;

  const toggleDay = (d) => setForm((f) => ({
    ...f,
    days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d],
  }));

  // Blank a number field stays blank (undefined) rather than coercing to 0,
  // which would violate the field's min.
  const numberOrBlank = (raw) => (raw === '' ? '' : Number(raw));

  const submit = () => {
    if (saving) return;
    if (!form.name.trim()) {
      setNameError(t('hr.shiftNameRequired'));
      return;
    }
    setNameError('');
    onSave(form);
  };

  return (
    <Modal isOpen={open} onClose={onClose} title={initial ? t('hr.editShift') : t('hr.newShift')}
      placement="right"
      footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose} disabled={saving}>{t('common:actions.cancel')}</Button><Button onClick={submit} disabled={saving}>{saving ? t('common:actions.saving') : t('common:actions.save')}</Button></div>}
    >
      <div className="space-y-3">
        <Input label={t('hr.shiftName')} id="shift-name" value={form.name}
          onChange={(e) => { setForm({ ...form, name: e.target.value }); if (nameError) setNameError(''); }} />
        {nameError ? <p className="-mt-2 text-xs text-red-600">{nameError}</p> : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input label={t('hr.startTime')} id="shift-start" type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
          <Input label={t('hr.halfDayTime')} id="shift-half" type="time" value={form.half_day} onChange={(e) => setForm({ ...form, half_day: e.target.value })} />
          <Input label={t('hr.endTime')} id="shift-end" type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label={t('hr.lateMarkAfter')} id="shift-late" type="number" min={0} value={form.late_after} onChange={(e) => setForm({ ...form, late_after: numberOrBlank(e.target.value) })} />
          <Input label={t('hr.maxCheckins')} id="shift-max" type="number" min={1} value={form.max_checkins} onChange={(e) => setForm({ ...form, max_checkins: numberOrBlank(e.target.value) })} />
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-slate-700">{t('hr.workingDays')}</p>
          <div className="flex flex-wrap gap-2">
            {DAY_OPTIONS.map((d) => (
              <label key={d} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-sm text-slate-700">
                <Checkbox checked={form.days.includes(d)} onChange={() => toggleDay(d)} />
                {t(`hr.dayShort.${d}`)}
              </label>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <Checkbox checked={form.is_default} onChange={() => setForm({ ...form, is_default: !form.is_default })} />
          {t('hr.setAsDefault')}
        </label>
      </div>
    </Modal>
  );
}

function EmployeeShiftsPanel() {
  const { t } = useTranslation('settings');
  // Honest empty start — no fabricated seed row; shifts exist only once the
  // admin creates them (browser-local until a backend shifts store exists).
  const [shifts, setShifts] = useState(() => loadState('hr.shifts', { list: [] }).list);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const persist = (next) => { setShifts(next); saveState('hr.shifts', { list: next }); };
  const openNew = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (shift) => { setEditing(shift); setModalOpen(true); };
  const handleSave = (form) => {
    if (saving) return;
    setSaving(true);
    try {
      // Normalize blank number fields back to their min before persisting.
      const clean = {
        ...form,
        late_after: form.late_after === '' ? 0 : Number(form.late_after),
        max_checkins: form.max_checkins === '' ? 1 : Number(form.max_checkins),
      };
      let next;
      if (editing) {
        next = shifts.map((s) => s.id === editing.id ? { ...s, ...clean } : s);
      } else {
        const id = Math.max(0, ...shifts.map((s) => s.id)) + 1;
        next = [...shifts, { ...clean, id }];
      }
      if (clean.is_default) next = next.map((s) => ({ ...s, is_default: s.id === (editing?.id ?? next[next.length - 1].id) }));
      persist(next);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
        {t('hr.shiftsBrowserNote')}
      </div>
      <Tooltip title={t('hr.addShiftTitle')} description={t('hr.addShiftDescription')}>
        <span className="inline-flex">
          <Button onClick={openNew}>
            <span className="inline-flex items-center gap-1.5">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
              {t('hr.addShiftTitle')}
            </span>
          </Button>
        </span>
      </Tooltip>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full divide-y divide-slate-100">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('columns.name')}</th>
              <th className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('hr.time')}</th>
              <th className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{t('hr.others')}</th>
              <th className="w-24 px-4 py-2 text-center text-xs font-semibold uppercase tracking-wider text-slate-500"></th>
              <th className="w-20 px-4 py-2 text-end text-xs font-semibold uppercase tracking-wider text-slate-500">{t('columns.action')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {shifts.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">{t('hr.noShifts')}</td></tr>
            ) : shifts.map((s) => (
              <tr key={s.id} className="text-sm">
                <td className="px-4 py-3">
                  <span className="inline-block rounded bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700">{s.name}</span>
                </td>
                <td className="px-4 py-3 text-slate-700">
                  <div>{t('hr.startTimeLabel', { time: s.start })}</div>
                  <div>{t('hr.halfDayLabel', { time: s.half_day })}</div>
                  <div>{t('hr.endTimeLabel', { time: s.end })}</div>
                </td>
                <td className="px-4 py-3 text-slate-700">
                  <div>{t('hr.lateMarkLabel', { minutes: s.late_after })}</div>
                  <div>{t('hr.maxCheckinsLabel', { count: s.max_checkins })}</div>
                  <div>{t('hr.officeOpensOn', { days: s.days.map((d) => t(`hr.dayShort.${d}`)).join(' ') })}</div>
                </td>
                <td className="px-4 py-3 text-center">
                  {s.is_default ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-700">
                      <span className="relative flex h-3 w-3 items-center justify-center">
                        <span className="absolute inline-flex h-3 w-3 rounded-full border-2 border-primary-500" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary-600" />
                      </span>
                      {t('hr.defaultShift')}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-end">
                  <Tooltip title={t('hr.editShiftTitle')} description={t('hr.editShiftDescription')}>
                    <button type="button" onClick={() => openEdit(s)} className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-700" aria-label={t('hr.editShift')}>
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5m-1.4-9.6a2 2 0 1 1 2.83 2.83L11.83 15.17 8 16l.83-3.83 9.77-9.77z" /></svg>
                    </button>
                  </Tooltip>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ShiftFormModal open={modalOpen} initial={editing} onClose={() => setModalOpen(false)} onSave={handleSave} saving={saving} />
    </div>
  );
}

/* -------------------- Shift Rotation tab -------------------- */
function ShiftRotationPanel() {
  const { t } = useTranslation('settings');
  // No backend endpoint exists for shift rotations (create / automate / run) yet.
  // The previous implementation only wrote to localStorage and simulated the
  // "Automate Shifts" / "Run Rotation" backend work, which violates the
  // "no fabricated data" rule. Until the API lands, this panel is read-only and
  // its actions are gated as "coming soon" rather than faking success.
  const rotations = [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled>
          <span className="inline-flex items-center gap-1.5">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
            {t('hr.addRotation')}
          </span>
        </Button>
        <Button disabled>
          <span className="inline-flex items-center gap-1.5">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
            {t('hr.automateShifts')}
          </span>
        </Button>
        <Button disabled>
          <span className="inline-flex items-center gap-1.5">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4v6h6M20 20v-6h-6M5 15a7 7 0 0 0 12.5 3M19 9A7 7 0 0 0 6.5 6" /></svg>
            {t('hr.runRotation')}
          </span>
        </Button>
        <span className="text-sm text-slate-500">{t('hr.comingSoon')}</span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full divide-y divide-slate-100">
          <thead className="bg-slate-50">
            <tr>
              {[t('hr.rotationName'), t('hr.employeeCount'), t('hr.replaceExisting'), t('hr.sendNotification'), t('hr.status')].map((h) => (
                <th key={h} className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {rotations.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">{t('hr.noDataInTable')}</td></tr>
            ) : rotations.map((r) => (
              <tr key={r.id} className="text-sm text-slate-700">
                <td className="px-4 py-3">{r.name}</td>
                <td className="px-4 py-3">{r.count}</td>
                <td className="px-4 py-3">{r.replace ? t('common:actions.yes') : t('common:actions.no')}</td>
                <td className="px-4 py-3">{r.notify ? t('common:actions.yes') : t('common:actions.no')}</td>
                <td className="px-4 py-3 capitalize">{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* -------------------- Incentives tab -------------------- */
function IncentivesSettingsPanel() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [state, setState] = useState({ incentives_enabled: true, auto_pay_completed_goals: false });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    incentiveService.settings()
      .then((res) => { if (active && res?.data) setState((s) => ({ ...s, ...res.data })); })
      .catch(() => { /* keep defaults */ })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await incentiveService.updateSettings(state);
      toast.success(updated(t('hr.incentiveEntity')));
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'save', entity: 'incentive settings' }));
    } finally {
      setSaving(false);
    }
  };
  useRegisterSettingsSave(handleSave, { saving });

  return (
    <div className="w-full space-y-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-800">{t('hr.incentivesEnabled')}</p>
            <p className="mt-0.5 text-xs text-slate-500">{t('hr.incentivesEnabledHint')}</p>
          </div>
          <Toggle checked={state.incentives_enabled} onChange={(v) => setState((s) => ({ ...s, incentives_enabled: v }))} ariaLabel={t('hr.incentivesEnabled')} />
        </div>
        <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white p-3.5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-800">{t('hr.autoPayGoals')}</p>
            <p className="mt-0.5 text-xs text-slate-500">{t('hr.autoPayGoalsHint')}</p>
          </div>
          <Toggle checked={state.auto_pay_completed_goals} onChange={(v) => setState((s) => ({ ...s, auto_pay_completed_goals: v }))} ariaLabel={t('hr.autoPayGoals')} />
        </div>
      </div>
      {!loaded ? <span className="inline-flex items-center gap-2 text-xs text-slate-400"><Spinner className="h-3.5 w-3.5" />{t('hr.loadingSettings')}</span> : null}
    </div>
  );
}

/* -------------------- QR Code tab -------------------- */
function QrCodePanel() {
  const { t } = useTranslation('settings');
  // No backend exists for QR check-in yet (no token issuance, no scan route),
  // so the whole panel is honestly gated as "coming soon" — the previous QR
  // image encoded a URL that resolved nowhere.
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">{t('nav.items.qrCode')}</p>
        <div className="flex items-center gap-3">
          <Toggle checked={false} disabled ariaLabel={t('hr.enableQr')} />
          <span className="text-sm text-slate-500">{t('hr.comingSoon')}</span>
        </div>
      </div>
      <p className="text-sm text-slate-500">
        {t('hr.qrDescription')}
      </p>
    </div>
  );
}

/* -------------------- Prefix Settings tab -------------------- */
const DEFAULT_PREFIX = { enabled: true, prefix: 'EMP', separator: '#', digits: 3 };

function PrefixSettingsPanel() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [state, setState] = useState(() => loadState('hr.prefix', DEFAULT_PREFIX));
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  // A blank digit field keeps the preview at a single digit without coercing the
  // input value itself to a number.
  const digitsForPreview = Math.max(1, Number(state.digits) || 1);
  const preview = useMemo(
    () => `${state.prefix}${state.separator}${'1'.padStart(digitsForPreview, '0')}`,
    [state.prefix, state.separator, digitsForPreview],
  );

  // Source of truth is the backend (Organization.settings). localStorage is only
  // the initial paint / offline fallback.
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    hrService.getPrefixSettings()
      .then((res) => {
        const data = res?.data;
        if (active && data) {
          const next = { ...DEFAULT_PREFIX, ...data };
          setState(next);
          saveState('hr.prefix', next);
        }
      })
      .catch((e) => {
        if (active) setLoadError(getErrorMessage(e, { action: 'load', entity: 'prefix settings' }));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const handleSave = async () => {
    if (saving) return;
    const payload = {
      enabled: !!state.enabled,
      prefix: state.prefix,
      separator: state.separator ?? '',
      digits: Math.max(1, Number(state.digits) || 1),
    };
    setSaving(true);
    try {
      const res = await hrService.savePrefixSettings(payload);
      const saved = { ...DEFAULT_PREFIX, ...(res?.data || payload) };
      setState(saved);
      saveState('hr.prefix', saved);
      toast.success(updated(t('hr.prefixEntity')));
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'save', entity: 'prefix settings' }));
    } finally {
      setSaving(false);
    }
  };
  useRegisterSettingsSave(handleSave, { saving });

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
        <Spinner className="h-4 w-4" />{t('hr.loadingPrefix')}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {loadError ? (
        <p className="text-sm font-medium text-red-600">{loadError}</p>
      ) : null}

      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">{t('hr.employeeId')}</p>
        <Toggle checked={state.enabled} onChange={(v) => setState((s) => ({ ...s, enabled: v }))} ariaLabel={t('hr.enablePrefix')} />
      </div>

      {state.enabled ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Input label={t('hr.employeePrefix')} id="prefix-prefix" value={state.prefix}
            onChange={(e) => setState((s) => ({ ...s, prefix: e.target.value }))} />
          <Input label={t('hr.employeeSeparator')} id="prefix-sep" value={state.separator}
            onChange={(e) => setState((s) => ({ ...s, separator: e.target.value }))} />
          <Input label={t('hr.employeeDigit')} id="prefix-digit" type="number" min={1} max={10} value={state.digits}
            onChange={(e) => setState((s) => ({ ...s, digits: e.target.value === '' ? '' : Number(e.target.value) }))} />
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('hr.employeeIdPreview')}</label>
            <input readOnly value={preview}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* -------------------- Container -------------------- */
/**
 * Settings host can drive the active sub-tab via props and hide the in-page tab
 * bar (when the sub-sections are surfaced in the left settings sidebar instead).
 * With no props it still works standalone: internal state + ?sub= URL sync.
 */
export default function HrPortalSettings({ activeSubTab: controlledSubTab = null, hideTabBar = false }) {
  const { t } = useTranslation('settings');
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeSubTab, setActiveSubTab] = useState(() => {
    const urlSub = searchParams.get('sub');
    return SUB_TABS.some((t) => t.key === urlSub) ? urlSub : 'attendance';
  });

  useEffect(() => {
    const urlSub = searchParams.get('sub');
    if (urlSub && SUB_TABS.some((t) => t.key === urlSub) && urlSub !== activeSubTab) {
      setActiveSubTab(urlSub);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const setSubTab = (key) => {
    setActiveSubTab(key);
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'hr_portal');
    next.set('sub', key);
    setSearchParams(next, { replace: true });
  };

  // Prop wins when provided (parent-controlled); else fall back to local state.
  const effectiveSubTab = controlledSubTab ?? activeSubTab;

  return (
    <div className="space-y-4">
      {!hideTabBar && (
        <div className="flex flex-wrap gap-2">
          {SUB_TABS.map((tab) => {
            const isActive = effectiveSubTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSubTab(tab.key)}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary-600 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {t(tab.labelKey)}
              </button>
            );
          })}
        </div>
      )}

      <Card>
        {effectiveSubTab === 'attendance' && <AttendanceSettingsPanel />}
        {effectiveSubTab === 'time_log' && <TimeLogSettingsPanel />}
        {effectiveSubTab === 'shifts' && <EmployeeShiftsPanel />}
        {effectiveSubTab === 'rotation' && <ShiftRotationPanel />}
        {effectiveSubTab === 'incentives' && <IncentivesSettingsPanel />}
        {effectiveSubTab === 'qr' && <QrCodePanel />}
        {effectiveSubTab === 'prefix' && <PrefixSettingsPanel />}
      </Card>
    </div>
  );
}
