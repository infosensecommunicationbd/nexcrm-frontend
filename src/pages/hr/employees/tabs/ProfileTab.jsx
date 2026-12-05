import { useState, useEffect, useMemo } from 'react';
import Card from '../../../../components/ui/Card';
import Input from '../../../../components/ui/Input';
import Select from '../../../../components/ui/Select';
import Textarea from '../../../../components/ui/Textarea';
import Button from '../../../../components/ui/Button';
import Badge from '../../../../components/ui/Badge';
import { InlineField, SectionEditor, FieldRow } from '../../../../components';
import { useToast } from '../../../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import i18n from '../../../../i18n';
import hrService from '../../../../services/hrService';
import { buildNamedOptions } from '../../../../utils/dropdownOptions';
import {
  HR_EMPLOYEE_STATUS_OPTIONS,
  HR_EMPLOYEE_STATUS_LABELS,
  HR_EMPLOYEE_STATUS_BADGE_COLOR,
  maritalStatusOptions,
} from '../../../../constants/crmOptions';
import { COUNTRY_OPTIONS, applyCountryDialCode } from '../../../../constants/countries';
import DynamicFormFields from '../../../../components/custom-fields/DynamicFormFields';
import DynamicDetailFields from '../../../../components/custom-fields/DynamicDetailFields';
import useFieldDefinitions from '../../../../components/custom-fields/useFieldDefinitions';
import { getErrorMessage, getFieldErrors } from '../../../../utils/apiError';
import { isValidPhone, PHONE_ERROR } from '../../../../utils/phone';
import { formatPhoneDisplay } from '../../../../utils/phoneFormat';

const SALUTATION_OPTS = [
  { value: '', label: '--' },
  { value: 'Mr', label: 'Mr' },
  { value: 'Ms', label: 'Ms' },
  { value: 'Mrs', label: 'Mrs' },
  { value: 'Dr', label: 'Dr' },
];

const GENDER_OPTS = [
  { value: '', label: '--' },
  { value: 'male', labelKey: 'options.male' },
  { value: 'female', labelKey: 'options.female' },
  { value: 'other', labelKey: 'options.other' },
];

const EMP_TYPE_OPTS = [
  { value: 'full-time', labelKey: 'options.fullTime' },
  { value: 'part-time', labelKey: 'options.partTime' },
  { value: 'contract', labelKey: 'options.contract' },
  { value: 'intern', labelKey: 'options.intern' },
];

const LANG_OPTS = [
  { value: 'English', labelKey: 'common:language.english' },
  { value: 'Spanish', labelKey: 'common:language.spanish' },
  { value: 'French', labelKey: 'common:language.french' },
  { value: 'German', label: 'Deutsch' },
  { value: 'Chinese', labelKey: 'common:language.chinese' },
  { value: 'Arabic', labelKey: 'common:language.arabic' },
];
const withLabels = (opts) => opts.map((o) => (o.labelKey ? { value: o.value, label: i18n.t(o.labelKey) } : o));

const ROLE_LABEL_KEYS = {
  employee: 'roles.employee',
  sales: 'roles.sales',
  'support-agent': 'roles.supportAgent',
  organization: 'roles.organizationAdmin',
  'super-admin': 'roles.systemAdmin',
  client: 'roles.client',
};
const roleLabel = (slug) => (ROLE_LABEL_KEYS[slug] ? i18n.t(`hr:${ROLE_LABEL_KEYS[slug]}`) : null);

const EMAIL_VALIDATOR = (v) => (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? i18n.t('hr:validation.invalidEmail') : '');

function workAnniversary(joiningDate) {
  if (!joiningDate) return null;
  const d = new Date(joiningDate);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  let years = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) years -= 1;
  if (years <= 0) {
    const months = Math.max(0, (today.getFullYear() - d.getFullYear()) * 12 + m);
    return i18n.t('hr:profile.tenureMonths', { count: months });
  }
  return i18n.t('hr:profile.tenureYears', { count: years });
}

function hydrateForm(employee) {
  if (!employee) return null;
  return {
    employee_id: employee.employee_id || '',
    salutation: employee.salutation || '',
    name: employee.name || '',
    email: employee.email || '',
    date_of_birth: employee.date_of_birth || '',
    designation_id: employee.designation_id || '',
    department_id: employee.department_id || '',
    country: employee.country || '',
    mobile: employee.mobile || '',
    gender: employee.gender || '',
    joining_date: employee.joining_date || '',
    reporting_to: employee.reporting_to || '',
    language: employee.language || 'English',
    address: employee.address || '',
    about: employee.about || '',
    login_allowed: employee.login_allowed ?? true,
    receive_email_notifications: employee.receive_email_notifications ?? true,
    hourly_rate: employee.hourly_rate ?? '',
    skills: employee.skills || '',
    probation_end_date: employee.probation_end_date || '',
    notice_period_start_date: employee.notice_period_start_date || '',
    notice_period_end_date: employee.notice_period_end_date || '',
    employment_type: employee.employment_type || 'full-time',
    marital_status: employee.marital_status || '',
    marriage_anniversary_date: employee.marriage_anniversary_date || '',
    business_address: employee.business_address || '',
    exit_date: employee.exit_date || '',
    status: employee.status || 'active',
    custom_fields: employee.custom_fields || {},
  };
}

/* ── Tiny presentational helpers (view mode) ──────────────────────────────── */

// "Edit fields" pencil link shown in a section header — opens the bulk
// SectionEditor for that card (mirrors the Contact detail page).
function EditFieldsButton({ onClick }) {
  const { t } = useTranslation('hr');
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 transition-colors hover:underline"
    >
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
      </svg>
      {t('profile.editFields')}
    </button>
  );
}

// Instant-save toggle row (Yes/No), used for the boolean account flags.
function ToggleRow({ label, checked, onToggle, disabled }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${checked ? 'bg-primary-600' : 'bg-slate-200'}`}
        aria-label={label}
        aria-pressed={checked}
      >
        <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : 'translate-x-1'}`} />
      </button>
    </div>
  );
}

export default function ProfileTab({ employee, editMode, onSaved, onPatched, onCancelEdit }) {
  const { t } = useTranslation('hr');
  const toast = useToast();
  const genderOptsT = useMemo(() => withLabels(GENDER_OPTS), []);
  const empTypeOptsT = useMemo(() => withLabels(EMP_TYPE_OPTS), []);
  const langOptsT = useMemo(() => withLabels(LANG_OPTS), []);
  const [form, setForm] = useState(() => hydrateForm(employee));
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [otherEmployees, setOtherEmployees] = useState([]);

  // View-mode bulk-edit ("Edit fields") state — one section open at a time.
  const [editSection, setEditSection] = useState(null); // null | 'basic' | 'personal' | 'employment'
  const [savingSection, setSavingSection] = useState(false);

  useEffect(() => {
    setForm(hydrateForm(employee));
  }, [employee]);

  // Dropdown option sources are needed by BOTH the full edit form and the new
  // inline selects in view mode, so load them whenever the employee changes.
  useEffect(() => {
    const fetchDropdowns = async () => {
      try {
        const [deptRes, desigRes, empRes] = await Promise.all([
          hrService.getDepartments({ per_page: 100 }),
          hrService.getDesignations({ per_page: 100 }),
          hrService.getEmployees({ per_page: 100 }),
        ]);
        setDepartments(deptRes.data?.items || []);
        setDesignations(desigRes.data?.items || []);
        setOtherEmployees((empRes.data?.items || []).filter((e) => String(e.id) !== String(employee.id)));
      } catch (e) {
        console.error('Failed to load profile dropdowns', e);
      }
    };
    fetchDropdowns();
  }, [employee.id]);

  const updateField = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    if (formErrors[field]) setFormErrors((e) => ({ ...e, [field]: undefined }));
  };

  const handleChange = (e) => updateField(e.target.name, e.target.value);

  const validate = () => {
    const errs = {};
    if (!form.employee_id?.trim?.()) errs.employee_id = t('validation.required');
    if (!form.name?.trim?.()) errs.name = t('validation.required');
    if (!form.email?.trim?.()) errs.email = t('validation.required');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = t('validation.invalidEmail');
    if (!form.designation_id) errs.designation_id = t('validation.required');
    if (!form.department_id) errs.department_id = t('validation.required');
    if (!isValidPhone(form.mobile)) errs.mobile = PHONE_ERROR;
    return errs;
  };

  const handleSave = async () => {
    const errs = validate();
    if (Object.keys(errs).length) {
      setFormErrors(errs);
      return;
    }
    setSaving(true);
    setFormErrors({});
    try {
      const payload = { ...form };
      Object.keys(payload).forEach((key) => {
        if (payload[key] === '') payload[key] = null;
      });
      if (form.hourly_rate !== '' && form.hourly_rate !== null) {
        payload.hourly_rate = parseFloat(form.hourly_rate);
      }
      const res = await hrService.updateEmployee(employee.id, payload);
      onSaved?.(res.data);
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { action: 'update', entity: 'employee' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  /* ── Inline-save helpers (view mode) ─────────────────────────────────────
     Each handler persists a partial update — the backend's UpdateHrEmployee
     request allows single-field PUTs (sometimes/nullable rules) — then hands
     the fresh resource back to the parent so the header stays in sync. */
  const persist = async (patch) => {
    const res = await hrService.updateEmployee(employee.id, patch);
    onPatched?.(res.data);
    return res.data;
  };

  // Single field (InlineField). Re-throws so the inline editor shows its own
  // error state and stays open for a retry, while the toast names the reason.
  const saveField = async (field, value) => {
    try {
      await persist({ [field]: value === '' ? null : value });
      toast.success(t('profile.savedToast'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('profile.saveFailed') }));
      throw err;
    }
  };

  // Boolean account flags (ToggleRow) — fire-and-forget with a toast on failure.
  const saveToggle = async (field, value) => {
    try {
      await persist({ [field]: value });
      toast.success(t('profile.savedToast'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('profile.saveFailed') }));
    }
  };

  // Bulk save from a SectionEditor — only the changed fields, one request.
  const saveFields = async (changes) => {
    if (!changes || Object.keys(changes).length === 0) { setEditSection(null); return; }
    try {
      setSavingSection(true);
      await persist(changes);
      setEditSection(null);
      toast.success(t('profile.changesSaved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('profile.saveChangesFailed') }));
    } finally {
      setSavingSection(false);
    }
  };

  /* ── Inline option sources + section field descriptors ───────────────────── */
  const designationOptions = useMemo(() => buildNamedOptions(designations, '--'), [designations]);
  const departmentOptions = useMemo(() => buildNamedOptions(departments, '--'), [departments]);
  const reportingOptions = useMemo(
    () => [{ value: '', label: '--' }, ...otherEmployees.map((e) => ({ value: e.id, label: e.name }))],
    [otherEmployees],
  );
  const maritalOptions = maritalStatusOptions(employee.gender);

  const BASIC_FIELDS = useMemo(() => [
    { key: 'employee_id', label: t('fields.employeeId') },
    { key: 'salutation', label: t('fields.salutation'), options: SALUTATION_OPTS },
    { key: 'name', label: t('fields.fullName') },
    { key: 'email', label: t('fields.email'), type: 'email', validator: EMAIL_VALIDATOR },
    { key: 'date_of_birth', label: t('fields.dateOfBirth'), type: 'date' },
    { key: 'designation_id', label: t('fields.designation'), options: designationOptions, validator: (v) => (!v ? t('validation.designationRequired') : '') },
    { key: 'department_id', label: t('fields.department'), options: departmentOptions, validator: (v) => (!v ? t('validation.departmentRequired') : '') },
    { key: 'status', label: t('fields.status'), options: HR_EMPLOYEE_STATUS_OPTIONS },
    { key: 'gender', label: t('fields.gender'), options: genderOptsT },
  ], [designationOptions, departmentOptions, genderOptsT, t]);

  const PERSONAL_FIELDS = useMemo(() => [
    { key: 'country', label: t('fields.country'), options: COUNTRY_OPTIONS },
    { key: 'mobile', label: t('fields.mobile') },
    { key: 'language', label: t('fields.language'), options: langOptsT },
    { key: 'marital_status', label: t('fields.maritalStatus'), options: maritalOptions },
    { key: 'marriage_anniversary_date', label: t('fields.marriageAnniversary'), type: 'date' },
    { key: 'reporting_to', label: t('fields.reportingTo'), options: reportingOptions },
    { key: 'address', label: t('fields.address'), type: 'textarea' },
    { key: 'business_address', label: t('fields.businessAddress'), type: 'textarea' },
    { key: 'about', label: t('fields.about'), type: 'textarea' },
  ], [reportingOptions, maritalOptions, langOptsT, t]);

  const EMPLOYMENT_FIELDS = useMemo(() => [
    { key: 'joining_date', label: t('fields.joiningDate'), type: 'date' },
    { key: 'employment_type', label: t('fields.employmentType'), options: empTypeOptsT },
    { key: 'hourly_rate', label: t('fields.hourlyRate'), type: 'number' },
    { key: 'skills', label: t('fields.skills') },
    { key: 'probation_end_date', label: t('fields.probationEndDate'), type: 'date' },
    { key: 'notice_period_start_date', label: t('fields.noticePeriodStart'), type: 'date' },
    { key: 'notice_period_end_date', label: t('fields.noticePeriodEnd'), type: 'date' },
    { key: 'exit_date', label: t('fields.exitDate'), type: 'date' },
  ], [empTypeOptsT, t]);

  const placeholder = <span className="text-slate-400">--</span>;

  if (editMode && form) {
    return (
      <div>
        {formErrors.general && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {formErrors.general}
          </div>
        )}

        <Card className="mb-6">
          <h3 className="mb-5 text-base font-semibold text-slate-900">{t('profile.basicInformation')}</h3>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Input label={t('fields.employeeId')} id="employee_id" name="employee_id" value={form.employee_id} onChange={handleChange} error={formErrors.employee_id} required />
            <Select label={t('fields.salutation')} id="salutation" name="salutation" value={form.salutation} onChange={handleChange} options={SALUTATION_OPTS} />
            <Input label={t('fields.name')} id="name" name="name" value={form.name} onChange={handleChange} error={formErrors.name} required />
            <Input label={t('fields.email')} id="email" name="email" type="email" value={form.email} onChange={handleChange} error={formErrors.email} required />
            <Input label={t('fields.dateOfBirth')} id="date_of_birth" name="date_of_birth" type="date" value={form.date_of_birth} onChange={handleChange} />
            <Select
              label={t('fields.designation')}
              id="designation_id"
              name="designation_id"
              value={form.designation_id}
              onChange={handleChange}
              error={formErrors.designation_id}
              required
              options={buildNamedOptions(designations, '--')}
            />
            <Select
              label={t('fields.department')}
              id="department_id"
              name="department_id"
              value={form.department_id}
              onChange={handleChange}
              error={formErrors.department_id}
              required
              options={buildNamedOptions(departments, '--')}
            />
            <Select label={t('fields.status')} id="status" name="status" value={form.status} onChange={handleChange} options={HR_EMPLOYEE_STATUS_OPTIONS} />
          </div>
        </Card>

        <Card className="mb-6 border-primary-200 bg-primary-50/30">
          <h3 className="mb-1 text-base font-semibold text-slate-900">{t('profile.rolePermissions')}</h3>
          <p className="mb-5 text-xs text-slate-500">
            {t('profile.roleHintEdit')}
          </p>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <p className="mb-1 block text-sm font-medium text-slate-900">{t('profile.systemRole')}</p>
              <Badge color="blue">
                {roleLabel(employee.user_role_slug || employee.user_role) || employee.user_role || t('profile.noAccount')}
              </Badge>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-900">{t('profile.loginAllowed')}</label>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="radio" checked={form.login_allowed === true} onChange={() => updateField('login_allowed', true)} className="text-primary-600" />
                  {t('common:actions.yes')}
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="radio" checked={form.login_allowed === false} onChange={() => updateField('login_allowed', false)} className="text-primary-600" />
                  {t('common:actions.no')}
                </label>
              </div>
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-900">{t('profile.emailNotifications')}</label>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="radio" checked={form.receive_email_notifications === true} onChange={() => updateField('receive_email_notifications', true)} className="text-primary-600" />
                  {t('common:actions.yes')}
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="radio" checked={form.receive_email_notifications === false} onChange={() => updateField('receive_email_notifications', false)} className="text-primary-600" />
                  {t('common:actions.no')}
                </label>
              </div>
            </div>
          </div>
        </Card>

        <Card className="mb-6">
          <h3 className="mb-5 text-base font-semibold text-slate-900">{t('profile.personalContact')}</h3>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Select
              label={t('fields.country')}
              id="country"
              name="country"
              value={form.country}
              options={COUNTRY_OPTIONS}
              searchable
              placeholder={t('employeeForm.selectCountry')}
              onChange={(e) => {
                const country = e.target.value;
                setForm((f) => ({ ...f, country, mobile: applyCountryDialCode(f.mobile, country) }));
              }}
            />
            <Input label={t('fields.mobile')} id="mobile" name="mobile" type="tel" value={form.mobile} onChange={handleChange} placeholder={t('employeeForm.mobilePlaceholder')} error={formErrors.mobile} />
            <Select label={t('fields.gender')} id="gender" name="gender" value={form.gender} onChange={handleChange} options={genderOptsT} />
            <Select label={t('fields.language')} id="language" name="language" value={form.language} onChange={handleChange} options={langOptsT} />
            <Select label={t('fields.maritalStatus')} id="marital_status" name="marital_status" value={form.marital_status} onChange={handleChange} options={maritalStatusOptions(form.gender)} />
            <Input label={t('fields.marriageAnniversary')} id="marriage_anniversary_date" name="marriage_anniversary_date" type="date" value={form.marriage_anniversary_date} onChange={handleChange} />
            <Select
              label={t('fields.reportingTo')}
              id="reporting_to"
              name="reporting_to"
              value={form.reporting_to}
              onChange={handleChange}
              options={[{ value: '', label: '--' }, ...otherEmployees.map((e) => ({ value: e.id, label: e.name }))]}
            />
          </div>
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            <Textarea
              label={t('fields.address')}
              id="address"
              rows={3}
              value={form.address}
              onChange={(e) => updateField('address', e.target.value)}
            />
            <Textarea
              label={t('fields.businessAddress')}
              id="business_address"
              rows={3}
              value={form.business_address}
              onChange={(e) => updateField('business_address', e.target.value)}
            />
            <Textarea
              className="md:col-span-2"
              label={t('fields.about')}
              id="about"
              rows={3}
              value={form.about}
              onChange={(e) => updateField('about', e.target.value)}
            />
          </div>
        </Card>

        <Card className="mb-6">
          <h3 className="mb-5 text-base font-semibold text-slate-900">{t('profile.employment')}</h3>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Input label={t('fields.joiningDate')} id="joining_date" name="joining_date" type="date" value={form.joining_date} onChange={handleChange} />
            <Select label={t('fields.employmentType')} id="employment_type" name="employment_type" value={form.employment_type} onChange={handleChange} options={empTypeOptsT} />
            <Input label={t('fields.hourlyRate')} id="hourly_rate" name="hourly_rate" type="number" step="0.01" value={form.hourly_rate} onChange={handleChange} />
            <Input label={t('fields.skills')} id="skills" name="skills" value={form.skills} onChange={handleChange} />
            <Input label={t('profile.probationEnd')} id="probation_end_date" name="probation_end_date" type="date" value={form.probation_end_date} onChange={handleChange} />
            <Input label={t('profile.noticePeriodStart')} id="notice_period_start_date" name="notice_period_start_date" type="date" value={form.notice_period_start_date} onChange={handleChange} />
            <Input label={t('profile.noticePeriodEnd')} id="notice_period_end_date" name="notice_period_end_date" type="date" value={form.notice_period_end_date} onChange={handleChange} />
            <Input label={t('fields.exitDate')} id="exit_date" name="exit_date" type="date" value={form.exit_date} onChange={handleChange} />
          </div>
        </Card>

        <EditCustomFields form={form} setForm={setForm} errors={formErrors} />

        <div className="flex items-center justify-end gap-3">
          <Button variant="secondary" onClick={onCancelEdit} disabled={saving}>{t('common:actions.cancel')}</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? t('common:actions.loading') : t('misc.saveChanges')}
          </Button>
        </div>
      </div>
    );
  }

  // -------- View mode (inline-editable, mirrors the Contact detail page) -----
  return (
    <div className="space-y-6">
      {/* Profile Info */}
      <Card className="!p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">{t('profile.profileInfo')}</h3>
          {editSection !== 'basic' && <EditFieldsButton onClick={() => setEditSection('basic')} />}
        </div>
        {editSection === 'basic' ? (
          <SectionEditor
            fields={BASIC_FIELDS}
            record={employee}
            saving={savingSection}
            onSave={saveFields}
            onCancel={() => setEditSection(null)}
          />
        ) : (
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <InlineField label={t('fields.employeeId')} value={employee.employee_id} onSave={(v) => saveField('employee_id', v)} />
            <InlineField label={t('fields.salutation')} value={employee.salutation} options={SALUTATION_OPTS} onSave={(v) => saveField('salutation', v)} />
            <InlineField label={t('fields.fullName')} value={employee.name} onSave={(v) => saveField('name', v)} />
            <InlineField label={t('fields.email')} value={employee.email} type="email" copyable validator={EMAIL_VALIDATOR} onSave={(v) => saveField('email', v)} />
            <InlineField label={t('fields.dateOfBirth')} value={employee.date_of_birth} type="date" onSave={(v) => saveField('date_of_birth', v)} />
            <InlineField
              label={t('fields.designation')}
              value={employee.designation_id ?? ''}
              options={designationOptions}
              validator={(v) => (!v ? t('validation.designationRequired') : '')}
              display={() => employee.designation?.name || placeholder}
              onSave={(v) => saveField('designation_id', v)}
            />
            <InlineField
              label={t('fields.department')}
              value={employee.department_id ?? ''}
              options={departmentOptions}
              validator={(v) => (!v ? t('validation.departmentRequired') : '')}
              display={() => employee.department?.name || placeholder}
              onSave={(v) => saveField('department_id', v)}
            />
            <InlineField
              label={t('fields.status')}
              value={employee.status}
              options={HR_EMPLOYEE_STATUS_OPTIONS}
              display={() => (
                <Badge color={HR_EMPLOYEE_STATUS_BADGE_COLOR[employee.status] || 'gray'}>
                  {HR_EMPLOYEE_STATUS_LABELS[employee.status] || employee.status}
                </Badge>
              )}
              onSave={(v) => saveField('status', v)}
            />
            <InlineField label={t('fields.gender')} value={employee.gender} options={genderOptsT} onSave={(v) => saveField('gender', v)} />
            <FieldRow label={t('profile.workAnniversary')} value={workAnniversary(employee.joining_date)} />
          </div>
        )}
      </Card>

      {/* Role & Permissions — system role is managed from the Employees list */}
      <Card className="!p-4">
        <h3 className="mb-1 text-sm font-semibold text-slate-900">{t('profile.rolePermissions')}</h3>
        <p className="mb-3 text-xs text-slate-500">
          {t('profile.roleHintView')}
        </p>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400 mb-0.5">{t('profile.systemRole')}</p>
            <Badge color="blue">
              {roleLabel(employee.user_role_slug || employee.user_role) || employee.user_role || t('profile.noAccount')}
            </Badge>
          </div>
          <FieldRow label={t('profile.accountStatus')} value={employee.account_status?.replace(/_/g, ' ') || '—'} />
          <ToggleRow label={t('profile.loginAllowed')} checked={!!employee.login_allowed} onToggle={(v) => saveToggle('login_allowed', v)} />
          <ToggleRow label={t('profile.emailNotifications')} checked={!!employee.receive_email_notifications} onToggle={(v) => saveToggle('receive_email_notifications', v)} />
        </div>
      </Card>

      {/* Personal & Contact */}
      <Card className="!p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">{t('profile.personalContact')}</h3>
          {editSection !== 'personal' && <EditFieldsButton onClick={() => setEditSection('personal')} />}
        </div>
        {editSection === 'personal' ? (
          <SectionEditor
            fields={PERSONAL_FIELDS}
            record={employee}
            saving={savingSection}
            onSave={saveFields}
            onCancel={() => setEditSection(null)}
          />
        ) : (
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <InlineField label={t('fields.country')} value={employee.country} options={COUNTRY_OPTIONS} onSave={(v) => saveField('country', v)} />
            <InlineField label={t('fields.mobile')} value={employee.mobile} copyable onSave={(v) => saveField('mobile', v)}
              display={employee.mobile ? (v) => formatPhoneDisplay(v, { country: employee.country }) : undefined} />
            <InlineField label={t('fields.language')} value={employee.language} options={langOptsT} onSave={(v) => saveField('language', v)} />
            <InlineField label={t('fields.maritalStatus')} value={employee.marital_status} options={maritalOptions} onSave={(v) => saveField('marital_status', v)} />
            <InlineField label={t('fields.marriageAnniversary')} value={employee.marriage_anniversary_date} type="date" onSave={(v) => saveField('marriage_anniversary_date', v)} />
            <InlineField
              label={t('fields.reportingTo')}
              value={employee.reporting_to ?? ''}
              options={reportingOptions}
              display={() => employee.reporting_to_employee?.name || placeholder}
              onSave={(v) => saveField('reporting_to', v)}
            />
            <div className="sm:col-span-2">
              <InlineField label={t('fields.address')} value={employee.address} type="textarea" onSave={(v) => saveField('address', v)} />
            </div>
            <div className="sm:col-span-2">
              <InlineField label={t('fields.businessAddress')} value={employee.business_address} type="textarea" onSave={(v) => saveField('business_address', v)} />
            </div>
            <div className="sm:col-span-2">
              <InlineField label={t('fields.about')} value={employee.about} type="textarea" onSave={(v) => saveField('about', v)} />
            </div>
          </div>
        )}
      </Card>

      {/* Employment */}
      <Card className="!p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">{t('profile.employment')}</h3>
          {editSection !== 'employment' && <EditFieldsButton onClick={() => setEditSection('employment')} />}
        </div>
        {editSection === 'employment' ? (
          <SectionEditor
            fields={EMPLOYMENT_FIELDS}
            record={employee}
            saving={savingSection}
            onSave={saveFields}
            onCancel={() => setEditSection(null)}
          />
        ) : (
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <InlineField label={t('fields.joiningDate')} value={employee.joining_date} type="date" onSave={(v) => saveField('joining_date', v)} />
            <InlineField label={t('fields.employmentType')} value={employee.employment_type} options={empTypeOptsT} onSave={(v) => saveField('employment_type', v)} />
            <InlineField
              label={t('fields.hourlyRate')}
              value={employee.hourly_rate ?? ''}
              type="number"
              display={() => (employee.hourly_rate ? `$${employee.hourly_rate}` : placeholder)}
              onSave={(v) => saveField('hourly_rate', v)}
            />
            <InlineField label={t('fields.skills')} value={employee.skills} onSave={(v) => saveField('skills', v)} />
            <InlineField label={t('fields.probationEndDate')} value={employee.probation_end_date} type="date" onSave={(v) => saveField('probation_end_date', v)} />
            <InlineField label={t('fields.noticePeriodStart')} value={employee.notice_period_start_date} type="date" onSave={(v) => saveField('notice_period_start_date', v)} />
            <InlineField label={t('fields.noticePeriodEnd')} value={employee.notice_period_end_date} type="date" onSave={(v) => saveField('notice_period_end_date', v)} />
            <InlineField label={t('fields.exitDate')} value={employee.exit_date} type="date" onSave={(v) => saveField('exit_date', v)} />
          </div>
        )}
      </Card>

      {/* Custom fields (org-defined, is_system=false) — click any value to edit */}
      <DynamicDetailFields
        entityType="hr_employee"
        record={employee}
        onSave={async (patch) => {
          await persist({ custom_fields: { ...(employee.custom_fields || {}), ...patch } });
        }}
      />
    </div>
  );
}

/**
 * Org-defined custom employee fields, shown inside the edit form. Renders nothing
 * when no custom fields are defined so the form doesn't gain an empty card.
 */
function EditCustomFields({ form, setForm, errors }) {
  const { t } = useTranslation('hr');
  const { definitions } = useFieldDefinitions('hr_employee');
  const hasCustom = definitions.some((d) => !d.is_system && d.is_visible);
  if (!hasCustom) return null;
  return (
    <Card className="mb-6">
      <h3 className="mb-5 text-base font-semibold text-slate-900">{t('profile.additionalInformation')}</h3>
      <DynamicFormFields entityType="hr_employee" values={form} onChange={setForm} errors={errors} customOnly />
    </Card>
  );
}
