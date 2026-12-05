import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../../components/ui/PageHeader';
import BackButton from '../../../components/ui/BackButton';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import Card from '../../../components/ui/Card';
import Textarea from '../../../components/ui/Textarea';
import Checkbox from '../../../components/ui/Checkbox';
import UserAvatar from '../../../components/ui/UserAvatar';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../constants/routes';
import hrService from '../../../services/hrService';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';

const shiftOptions = (t) => [
  { value: 'day_off', label: t('shifts.dayOff') }, { value: 'general', label: t('shifts.generalShift') },
  { value: 'morning', label: t('shifts.morningShift') }, { value: 'evening', label: t('shifts.eveningShift') },
  { value: 'night', label: t('shifts.nightShift') },
];

const assignByOptions = (t) => [
  { value: 'date', label: t('shifts.singleDate') },
  { value: 'multiple', label: t('shifts.multipleDates') },
  { value: 'month', label: t('shifts.wholeMonth') },
];

function expandMonth(yyyyMm) {
  if (!yyyyMm) return [];
  const parts = String(yyyyMm).split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  if (!year || !month) return [];
  const lastDay = new Date(year, month, 0).getDate();
  const out = [];
  for (let d = 1; d <= lastDay; d++) {
    out.push(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return out;
}

function formatDateChip(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function BulkShiftAssign() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [form, setForm] = useState({
    department_id: '', employee_ids: [], shift_type: 'day_off',
    assign_by: 'date', date: '', dates: [], month: '', remark: '', send_email: false,
  });
  const [pendingDate, setPendingDate] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      hrService.getDepartments({ per_page: 100 }),
      hrService.getEmployees({ per_page: 100 }),
    ]).then(([deptRes, empRes]) => {
      if (cancelled) return;
      setDepartments(deptRes?.data?.items || []);
      setEmployees(empRes?.data?.items || []);
    }).catch((e) => { console.error('Failed to load departments and employees', e); });
    return () => { cancelled = true; };
  }, []);

  // The HR Employee API returns `designation` and `department` as relation
  // objects (DesignationResource / DepartmentResource). Render only string
  // fields to React; never the whole relation object (causes React error #31).
  const designationLabel = (e) => (typeof e?.designation === 'object' ? e.designation?.name : e?.designation) || '';

  // Compute filtered list inline — no useMemo/useEffect to avoid any chance of
  // a render loop. The list is small enough that this is free.
  const q = employeeSearch.trim().toLowerCase();
  const filteredEmployees = (employees || []).filter((e) => {
    if (!e) return false;
    if (form.department_id && String(e.department_id) !== String(form.department_id)) return false;
    if (!q) return true;
    const name = String(e.name || '').toLowerCase();
    const email = String(e.email || '').toLowerCase();
    const desig = designationLabel(e).toLowerCase();
    return name.includes(q) || email.includes(q) || desig.includes(q);
  });

  const allSelected = filteredEmployees.length > 0 && filteredEmployees.every((e) => form.employee_ids.includes(e.id));

  const toggleEmployee = (empId) => {
    setForm((f) => ({
      ...f,
      employee_ids: f.employee_ids.includes(empId)
        ? f.employee_ids.filter((id) => id !== empId)
        : [...f.employee_ids, empId],
    }));
    setErrors((e) => ({ ...e, employee_ids: '' }));
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      const visibleIds = new Set(filteredEmployees.map((e) => e.id));
      setForm((f) => ({ ...f, employee_ids: f.employee_ids.filter((id) => !visibleIds.has(id)) }));
    } else {
      setForm((f) => {
        const next = new Set(f.employee_ids);
        filteredEmployees.forEach((e) => next.add(e.id));
        return { ...f, employee_ids: Array.from(next) };
      });
    }
  };

  const addPendingDate = () => {
    if (!pendingDate) return;
    setForm((f) => f.dates.includes(pendingDate) ? f : { ...f, dates: [...f.dates, pendingDate].sort() });
    setPendingDate('');
    setErrors((e) => ({ ...e, date: '' }));
  };

  const removeDateChip = (iso) => {
    setForm((f) => ({ ...f, dates: f.dates.filter((d) => d !== iso) }));
  };

  const resolveDates = () => {
    if (form.assign_by === 'date') return form.date ? [form.date] : [];
    if (form.assign_by === 'multiple') return form.dates;
    if (form.assign_by === 'month') return expandMonth(form.month);
    return [];
  };

  const handleSave = async () => {
    const dates = resolveDates();
    const errs = {};
    if (!form.employee_ids.length) errs.employee_ids = t('shifts.selectEmployee');
    if (dates.length === 0) errs.date = t('shifts.pickDate');
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setSaving(true);
    try {
      await hrService.bulkAssignShifts({
        employee_ids: form.employee_ids,
        shift_type: form.shift_type,
        dates,
        remark: form.remark,
        send_email: form.send_email,
      });
      navigate(ROUTES.HR_SHIFT_ROSTER);
    } catch (err) {
      setErrors({ date: getErrorMessage(err, { action: 'save', entity: 'shifts', fallback: t('shifts.failedAssign') }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={t('shifts.assignBulk')}
        description={t('shifts.assignBulkPageDescription')}
        leftActions={<BackButton onClick={() => navigate(ROUTES.HR_SHIFT_ROSTER)} label={t('shifts.roster')} />}
      />

      <Card>
        {/* Override warning */}
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          <svg className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.008v.008H12v-.008zM5.072 19h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <div>
            <p className="text-sm font-semibold text-amber-900">{t('shifts.headsUp')}</p>
            <p className="text-sm text-amber-800">{t('shifts.headsUpMessage')}</p>
          </div>
        </div>

        <div className="space-y-8">
          {/* Section A — Who */}
          <section>
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-slate-900">{t('shifts.who')}</h3>
              <p className="mt-0.5 text-xs text-slate-500">{t('shifts.whoDescription')}</p>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <Select
                label={t('status.department')}
                id="bulk-dept"
                value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                options={buildNamedOptions(departments, t('shifts.allDepartments'))}
              />

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-sm font-medium text-slate-900">
                    {t('status.employees')} <span className="text-red-500">*</span>
                  </label>
                  <span className="text-xs text-slate-500">
                    {t('shifts.selectedOfCount', { selected: form.employee_ids.length, total: filteredEmployees.length })}
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200">
                  <div className="flex items-center gap-2 border-b border-slate-200 p-2">
                    <Input
                      id="bulk-emp-search"
                      placeholder={t('shifts.searchPlaceholder')}
                      value={employeeSearch}
                      onChange={(e) => setEmployeeSearch(e.target.value)}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={toggleSelectAll}
                      disabled={filteredEmployees.length === 0}
                    >
                      {allSelected ? tc('actions.clearAll') : t('shifts.selectAll')}
                    </Button>
                  </div>
                  <div className="max-h-64 overflow-y-auto py-1">
                    {filteredEmployees.length === 0 ? (
                      <p className="px-4 py-6 text-center text-sm text-slate-400">{t('shifts.noEmployeesMatch')}</p>
                    ) : (
                      filteredEmployees.map((emp) => {
                        const checked = form.employee_ids.includes(emp.id);
                        return (
                          <label
                            key={emp.id}
                            className="flex w-full cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-slate-50"
                          >
                            <Checkbox
                              checked={checked}
                              onChange={() => toggleEmployee(emp.id)}
                            />
                            <UserAvatar user={{ name: emp.name, avatar_url: emp.profile_picture }} size={32} className="flex-shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium text-slate-900">{emp.name}</div>
                              <div className="truncate text-xs text-slate-500">{designationLabel(emp) || emp.email || '—'}</div>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
                {errors.employee_ids && <p className="mt-1 text-sm text-red-600">{errors.employee_ids}</p>}
              </div>
            </div>
          </section>

          {/* Section B — When & What */}
          <section className="border-t border-slate-200 pt-6">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-slate-900">{t('shifts.whenWhat')}</h3>
              <p className="mt-0.5 text-xs text-slate-500">{t('shifts.whenWhatDescription')}</p>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <Select
                label={t('shifts.employeeShift')}
                id="bulk-shift"
                value={form.shift_type}
                onChange={(e) => setForm({ ...form, shift_type: e.target.value })}
                options={shiftOptions(t)}
              />

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-900">{t('shifts.assignBy')}</label>
                <div className="inline-flex w-full rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {assignByOptions(t).map((opt) => {
                    const active = form.assign_by === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm({ ...form, assign_by: opt.value })}
                        className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 ${
                          active ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-5">
              {form.assign_by === 'date' && (
                <Input
                  label={t('status.date')}
                  id="bulk-date"
                  type="date"
                  value={form.date}
                  onChange={(e) => { setForm({ ...form, date: e.target.value }); setErrors((er) => ({ ...er, date: '' })); }}
                  error={errors.date}
                  className="max-w-xs"
                />
              )}

              {form.assign_by === 'multiple' && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-900">{t('shifts.dates')}</label>
                  <div className="flex items-end gap-2">
                    <Input
                      id="bulk-multi-date"
                      type="date"
                      value={pendingDate}
                      onChange={(e) => setPendingDate(e.target.value)}
                      className="max-w-xs flex-1"
                    />
                    <Button type="button" variant="secondary" onClick={addPendingDate} disabled={!pendingDate}>
                      {tc('actions.add')}
                    </Button>
                  </div>
                  {form.dates.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {form.dates.map((iso) => (
                        <span key={iso} className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-xs font-medium text-primary-700">
                          {formatDateChip(iso)}
                          <button
                            type="button"
                            onClick={() => removeDateChip(iso)}
                            aria-label={t('shifts.removeDate', { date: formatDateChip(iso) })}
                            className="text-primary-600 hover:text-primary-900"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  {errors.date && <p className="mt-1 text-sm text-red-600">{errors.date}</p>}
                </div>
              )}

              {form.assign_by === 'month' && (
                <div>
                  <Input
                    label={t('attendance.month')}
                    id="bulk-month"
                    type="month"
                    value={form.month}
                    onChange={(e) => { setForm({ ...form, month: e.target.value }); setErrors((er) => ({ ...er, date: '' })); }}
                    error={errors.date}
                    className="max-w-xs"
                  />
                  {form.month && (
                    <p className="mt-1 text-xs text-slate-500">
                      {t('shifts.willAssign', { count: expandMonth(form.month).length, month: form.month })}
                    </p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Section C — Notes & Notification */}
          <section className="border-t border-slate-200 pt-6">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-slate-900">{t('shifts.notesNotification')}</h3>
              <p className="mt-0.5 text-xs text-slate-500">{t('shifts.notesDescription')}</p>
            </div>
            <div className="space-y-5">
              <Textarea
                label={t('shifts.remark')}
                id="bulk-remark"
                rows={3}
                value={form.remark}
                onChange={(e) => setForm({ ...form, remark: e.target.value })}
                placeholder={t('shifts.remarkPlaceholder')}
              />

              <label className="flex items-start gap-3 cursor-pointer">
                <Checkbox
                  checked={form.send_email}
                  onChange={(e) => setForm({ ...form, send_email: e.target.checked })}
                  className="mt-0.5"
                />
                <div>
                  <p className="text-sm font-medium text-slate-900">{t('shifts.sendEmail')}</p>
                  <p className="text-xs text-slate-500">{t('shifts.notifyByEmail')}</p>
                </div>
              </label>
            </div>
          </section>
        </div>

        <div className="mt-8 flex items-center justify-end gap-3 border-t border-slate-200 pt-6">
          <Button variant="secondary" onClick={() => navigate(ROUTES.HR_SHIFT_ROSTER)}>{tc('actions.cancel')}</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? tc('actions.loading') : tc('actions.save')}</Button>
        </div>
      </Card>
    </div>
  );
}
