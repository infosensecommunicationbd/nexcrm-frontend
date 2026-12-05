import { useState, useEffect } from 'react';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import Card from '../../../components/ui/Card';
import Checkbox from '../../../components/ui/Checkbox';
import { useTranslation } from 'react-i18next';
import { ATTENDANCE_SOURCE_OPTIONS } from '../../../constants/crmOptions';
import hrService from '../../../services/hrService';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';

const MONTH_KEYS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

/**
 * The attendance-marking form, shared by the standalone /hr/attendance/mark
 * page and the slide-over drawer on the Attendance list.
 *
 * @param onSuccess  called after a successful save (page navigates back; drawer closes + refetches)
 * @param onCancel   called when the user cancels
 * @param embedded   when true, drop the Card wrapper (the drawer supplies its own padding/scroll)
 */
export default function MarkAttendanceForm({ onSuccess, onCancel, embedded = false }) {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const now = new Date();
  const months = MONTH_KEYS.map((k, i) => ({ value: String(i + 1), label: t(`months.${k}`) }));
  const workingFromOpts = ATTENDANCE_SOURCE_OPTIONS.map((o) => ({ ...o, label: t(`status.${o.value}`) }));
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [filteredEmployees, setFilteredEmployees] = useState([]);
  const [form, setForm] = useState({
    department_id: '', employee_ids: [], mark_by: 'month',
    year: String(now.getFullYear()), month: String(now.getMonth() + 1),
    date: '', clock_in: '08:00', clock_out: '17:00',
    clock_in_location: '', clock_out_location: '',
    working_from_in: 'office', working_from_out: 'office',
    is_late: false, is_half_day: false, overwrite: false,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      hrService.getDepartments({ per_page: 100 }),
      hrService.getEmployees({ per_page: 100 }),
    ]).then(([deptRes, empRes]) => {
      setDepartments(deptRes.data?.items || []);
      const emps = empRes.data?.items || [];
      setEmployees(emps);
      setFilteredEmployees(emps);
    }).catch((e) => { console.error('Failed to load departments and employees', e); });
  }, []);

  useEffect(() => {
    if (form.department_id) {
      setFilteredEmployees(employees.filter((e) => String(e.department_id) === String(form.department_id)));
    } else {
      setFilteredEmployees(employees);
    }
  }, [form.department_id, employees]);

  const handleEmployeeToggle = (empId) => {
    setForm((f) => ({
      ...f,
      employee_ids: f.employee_ids.includes(empId)
        ? f.employee_ids.filter((id) => id !== empId)
        : [...f.employee_ids, empId],
    }));
  };

  const handleSave = async () => {
    const errs = {};
    if (!form.employee_ids.length) errs.employee_ids = t('attendance.selectEmployee');
    if (form.mark_by === 'date' && !form.date) errs.date = t('status.required');
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setSaving(true);
    try {
      if (form.mark_by === 'month') {
        await hrService.bulkMarkAttendance({
          employee_ids: form.employee_ids,
          month: parseInt(form.month), year: parseInt(form.year),
          clock_in: form.clock_in, clock_out: form.clock_out,
          clock_in_location: form.clock_in_location, clock_out_location: form.clock_out_location,
          working_from_in: form.working_from_in, working_from_out: form.working_from_out,
          is_late: form.is_late, is_half_day: form.is_half_day, overwrite: form.overwrite,
        });
      } else {
        for (const empId of form.employee_ids) {
          await hrService.markAttendance({
            employee_id: empId, date: form.date, status: 'present',
            clock_in: form.clock_in, clock_out: form.clock_out,
            clock_in_location: form.clock_in_location, clock_out_location: form.clock_out_location,
            working_from_in: form.working_from_in, working_from_out: form.working_from_out,
            is_late: form.is_late, is_half_day: form.is_half_day, overwrite: form.overwrite,
          });
        }
      }
      onSuccess?.();
    } catch (err) {
      setErrors({ date: getErrorMessage(err, { action: 'save', entity: 'attendance', fallback: t('attendance.failedToMark') }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  const yearOptions = Array.from({ length: 5 }, (_, i) => {
    const y = now.getFullYear() - 2 + i;
    return { value: String(y), label: String(y) };
  });

  const body = (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
        <Select label={t('status.department')} id="att-dept" value={form.department_id}
          onChange={(e) => setForm({ ...form, department_id: e.target.value })}
          options={buildNamedOptions(departments, '--')} />
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-1">{t('status.employees')} *</label>
          <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg p-3 space-y-2">
            {filteredEmployees.length === 0 ? (
              <p className="text-sm text-slate-400">{t('attendance.noEmployeesFound')}</p>
            ) : (
              filteredEmployees.map((emp) => (
                <label key={emp.id} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <Checkbox checked={form.employee_ids.includes(emp.id)}
                    onChange={() => handleEmployeeToggle(emp.id)} />
                  {emp.name}
                </label>
              ))
            )}
          </div>
          {errors.employee_ids && <p className="mt-1 text-sm text-red-600">{errors.employee_ids}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-2">{t('attendance.markBy')}</label>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" checked={form.mark_by === 'month'} onChange={() => setForm({ ...form, mark_by: 'month' })} className="text-primary-600" />
              {t('attendance.month')}
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" checked={form.mark_by === 'date'} onChange={() => setForm({ ...form, mark_by: 'date' })} className="text-primary-600" />
              {t('status.date')}
            </label>
          </div>
        </div>
        {form.mark_by === 'month' ? (
          <>
            <Select label={`${t('attendance.year')} *`} id="att-year" value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })} options={yearOptions} />
            <Select label={`${t('attendance.month')} *`} id="att-month" value={form.month}
              onChange={(e) => setForm({ ...form, month: e.target.value })} options={months} />
          </>
        ) : (
          <Input label={`${t('status.date')} *`} id="att-date" type="date" value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })} error={errors.date} />
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        <Input label={t('attendance.clockIn')} required id="att-in" type="time" value={form.clock_in}
          onChange={(e) => setForm({ ...form, clock_in: e.target.value })} />
        <Input label={t('attendance.location')} id="att-in-loc" value={form.clock_in_location}
          onChange={(e) => setForm({ ...form, clock_in_location: e.target.value })} />
        <Select label={t('attendance.workingFrom')} required id="att-in-wf" value={form.working_from_in}
          onChange={(e) => setForm({ ...form, working_from_in: e.target.value })} options={workingFromOpts} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        <Input label={t('attendance.clockOut')} id="att-out" type="time" value={form.clock_out}
          onChange={(e) => setForm({ ...form, clock_out: e.target.value })} />
        <Input label={t('attendance.location')} id="att-out-loc" value={form.clock_out_location}
          onChange={(e) => setForm({ ...form, clock_out_location: e.target.value })} />
        <Select label={t('attendance.workingFrom')} required id="att-out-wf" value={form.working_from_out}
          onChange={(e) => setForm({ ...form, working_from_out: e.target.value })} options={workingFromOpts} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-2">{t('status.late')}</label>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" checked={form.is_late === true} onChange={() => setForm({ ...form, is_late: true })} className="text-primary-600" />
              {tc('actions.yes')}
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" checked={form.is_late === false} onChange={() => setForm({ ...form, is_late: false })} className="text-primary-600" />
              {tc('actions.no')}
            </label>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-2">{t('status.halfDay')}</label>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" checked={form.is_half_day === true} onChange={() => setForm({ ...form, is_half_day: true })} className="text-primary-600" />
              {tc('actions.yes')}
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" checked={form.is_half_day === false} onChange={() => setForm({ ...form, is_half_day: false })} className="text-primary-600" />
              {tc('actions.no')}
            </label>
          </div>
        </div>
      </div>

      <div className="mb-6">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <Checkbox checked={form.overwrite}
            onChange={(e) => setForm({ ...form, overwrite: e.target.checked })} />
          {t('attendance.overwrite')}
        </label>
      </div>

      <div className="flex items-center justify-end gap-3">
        <Button variant="secondary" onClick={() => onCancel?.()}>{tc('actions.cancel')}</Button>
        <Button onClick={handleSave} disabled={saving}>{saving ? tc('actions.loading') : tc('actions.save')}</Button>
      </div>
    </>
  );

  if (embedded) {
    return <div className="space-y-0">{body}</div>;
  }

  return (
    <Card>
      <h3 className="text-base font-semibold text-slate-900 mb-5">{t('attendance.details')}</h3>
      {body}
    </Card>
  );
}
