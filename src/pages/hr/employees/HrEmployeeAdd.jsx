import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../../components/ui/PageHeader';
import BackButton from '../../../components/ui/BackButton';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import Textarea from '../../../components/ui/Textarea';
import Card from '../../../components/ui/Card';
import KebabMenu from '../../../components/ui/KebabMenu';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import DynamicFormFields from '../../../components/custom-fields/DynamicFormFields';
import useFieldDefinitions from '../../../components/custom-fields/useFieldDefinitions';
import useSystemFieldConfig from '../../../components/custom-fields/useSystemFieldConfig';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../constants/routes';
import { COUNTRY_OPTIONS, applyCountryDialCode } from '../../../constants/countries';
import { maritalStatusOptions } from '../../../constants/crmOptions';
import hrService from '../../../services/hrService';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import { isValidPhone, PHONE_ERROR } from '../../../utils/phone';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';
import { useToast } from '../../../components/ui/Toast';

const initialForm = {
  employee_id: '', salutation: '', name: '', email: '', date_of_birth: '',
  designation_id: '', department_id: '', country: '', mobile: '', gender: '',
  joining_date: '', reporting_to: '', language: 'English',
  address: '', about: '', other_details: '', login_allowed: true,
  receive_email_notifications: true, hourly_rate: '', skills: '',
  probation_end_date: '', notice_period_start_date: '', notice_period_end_date: '',
  employment_type: 'full-time', marital_status: '', business_address: '',
  user_role: 'employee',
  custom_fields: {},
};

export default function HrEmployeeAdd() {
  const { t } = useTranslation('hr');
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [assignableRoles, setAssignableRoles] = useState([]);
  // 'details' = fill the full form (auto-invites on save); 'link' = generate/email
  // a single-use link the new hire self-registers through.
  const [mode, setMode] = useState('details');
  const [inviteRole, setInviteRole] = useState('');
  // Department + designation the admin pre-assigns to the joiner (the public
  // self-signup form never exposes the org's lists, so the admin owns this).
  const [inviteDepartmentId, setInviteDepartmentId] = useState('');
  const [inviteDesignationId, setInviteDesignationId] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [inviteSending, setInviteSending] = useState(false);
  const [inviteSent, setInviteSent] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  // Honor the admin-controlled Required/Visible toggles (Settings → Custom Fields)
  // for system fields. name + email are backend-essential → always visible + required.
  const sys = useSystemFieldConfig('hr_employee', ['name', 'email']);
  const [confirm, ConfirmDialogEl] = useConfirm();

  // Defining a custom field happens in Settings, which navigates away from this
  // form and discards anything entered. Warn before leaving. Lives here (not the
  // card) so the header three-dot menu can trigger it too.
  const goToCustomFields = async () => {
    const ok = await confirm({
      title: t('employeeForm.discardTitle'),
      message: t('employeeForm.discardMessage'),
      confirmLabel: t('employeeForm.discardContinue'),
      cancelLabel: t('employeeForm.stayOnPage'),
      variant: 'info',
      requireText: false, // navigation warning, not a destructive delete — single click
    });
    if (ok) navigate('/settings?tab=custom_fields&entity=hr_employee');
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [deptRes, desigRes, empRes, idRes, rolesRes] = await Promise.all([
          hrService.getDepartments({ per_page: 100 }),
          hrService.getDesignations({ per_page: 100 }),
          hrService.getEmployees({ per_page: 100 }),
          hrService.getNextEmployeeId(),
          hrService.getAssignableRoles(),
        ]);
        setDepartments(deptRes.data?.items || []);
        setDesignations(desigRes.data?.items || []);
        setEmployees(empRes.data?.items || []);
        setAssignableRoles(rolesRes.data || []);
        if (idRes.data?.next_id) {
          setForm((f) => ({ ...f, employee_id: idRes.data.next_id }));
        }
      } catch (e) { console.error('Failed to load employee form options', e); }
    };
    fetchData();
  }, []);

  const updateField = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  // Selecting a country also fills the Mobile field's international dialing code
  // (swapping any existing code, preserving the local number the user typed).
  const handleCountryChange = (countryName) => {
    setForm((f) => ({
      ...f,
      country: countryName,
      mobile: applyCountryDialCode(f.mobile, countryName),
    }));
    if (errors.country) setErrors((e) => ({ ...e, country: undefined }));
  };

  const validate = () => {
    const errs = {};
    if (sys.isVisible('employee_id') && !form.employee_id.trim()) errs.employee_id = t('validation.required');
    if (!form.name.trim()) errs.name = t('validation.required');
    if (!form.email.trim()) errs.email = t('validation.required');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = t('validation.invalidEmail');
    if (sys.isVisible('designation_id') && !form.designation_id) errs.designation_id = t('validation.required');
    if (sys.isVisible('department_id') && !form.department_id) errs.department_id = t('validation.required');
    // System fields: required only when the admin toggle (Settings → Custom Fields) says so.
    if (sys.isRequired('mobile') && !form.mobile.trim()) errs.mobile = t('validation.required');
    else if (!isValidPhone(form.mobile)) errs.mobile = PHONE_ERROR;
    if (sys.isRequired('joining_date') && !form.joining_date) errs.joining_date = t('validation.required');
    return errs;
  };

  const handleSave = async () => {
    // Built-in (system) fields toggled "Required" in Settings → Custom Fields.
    const sysErrors = sys.missingRequired(form);
    const errs = { ...sysErrors, ...validate() };
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form };
      Object.keys(payload).forEach((key) => {
        if (payload[key] === '') payload[key] = null;
      });
      payload.login_allowed = form.login_allowed;
      payload.receive_email_notifications = form.receive_email_notifications;
      if (form.hourly_rate) payload.hourly_rate = parseFloat(form.hourly_rate);
      const res = await hrService.createEmployee(payload);
      // The backend auto-emails the activation invite; surface what happened.
      toast?.success?.(res?.message || t('employees.created'));
      navigate(ROUTES.HR_EMPLOYEES);
    } catch (err) {
      setErrors({ email: getErrorMessage(err, { action: 'create', entity: 'employee' }), ...getFieldErrors(err) });
    } finally {
      setSaving(false);
    }
  };

  // ---- Invite by link ----
  const handleGenerateLink = async () => {
    setInviteSending(true);
    try {
      const res = await hrService.generateInviteLink({
        role: inviteRole || undefined,
        department_id: inviteDepartmentId || undefined,
        designation_id: inviteDesignationId || undefined,
      });
      setInviteLink(res.data?.link || '');
    } catch (err) {
      toast?.error?.(getErrorMessage(err, { action: 'create', entity: t('employeeForm.inviteLink'), fallback: t('employeeForm.generateLinkFailed') }));
    } finally {
      setInviteSending(false);
    }
  };

  const handleSendInviteEmail = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) {
      toast?.error?.(t('validation.invalidEmailInvite'));
      return;
    }
    setInviteSending(true);
    try {
      await hrService.sendInvitation({
        email: inviteEmail.trim(),
        role: inviteRole || undefined,
        department_id: inviteDepartmentId || undefined,
        designation_id: inviteDesignationId || undefined,
        method: 'email',
      });
      setInviteSent(true);
      toast?.success?.(t('employees.inviteSent', { email: inviteEmail.trim() }));
    } catch (err) {
      toast?.error?.(getErrorMessage(err, { action: 'create', entity: 'invitation', fallback: t('employeeForm.inviteFailed') }));
    } finally {
      setInviteSending(false);
    }
  };

  const handleCopyLink = () => {
    if (!inviteLink) return;
    navigator.clipboard.writeText(inviteLink);
    setLinkCopied(true);
    toast?.success?.(t('employeeForm.linkCopied'));
    setTimeout(() => setLinkCopied(false), 2000);
  };

  // Top-bar primary action for the Invite-by-link tab: generate the link, or copy
  // it once it exists. Keeps the link tab's footer in step with the details tab
  // (which shows Save) instead of leaving it Cancel-only.
  const handleLinkPrimary = () => {
    if (inviteLink) handleCopyLink();
    else handleGenerateLink();
  };

  const salutationOpts = [
    { value: '', label: '--' }, { value: 'Mr', label: 'Mr' },
    { value: 'Ms', label: 'Ms' }, { value: 'Mrs', label: 'Mrs' }, { value: 'Dr', label: 'Dr' },
  ];
  const genderOpts = [
    { value: '', label: '--' }, { value: 'male', label: t('options.male') },
    { value: 'female', label: t('options.female') }, { value: 'other', label: t('options.other') },
  ];
  const empTypeOpts = [
    { value: 'full-time', label: t('options.fullTime') }, { value: 'part-time', label: t('options.partTime') },
    { value: 'contract', label: t('options.contract') }, { value: 'intern', label: t('options.intern') },
  ];
  const maritalOpts = useMemo(() => maritalStatusOptions(form.gender), [form.gender]);
  const langOpts = [
    { value: 'English', label: t('common:language.english') }, { value: 'Spanish', label: t('common:language.spanish') },
    { value: 'French', label: t('common:language.french') }, { value: 'German', label: 'Deutsch' },
    { value: 'Chinese', label: t('common:language.chinese') }, { value: 'Arabic', label: t('common:language.arabic') },
  ];

  // Stable option references so typing in a searchable Select never remounts it.
  const designationOptions = useMemo(() => buildNamedOptions(designations, '--'), [designations]);
  const departmentOptions = useMemo(() => buildNamedOptions(departments, '--'), [departments]);
  const reportingOptions = useMemo(
    () => [{ value: '', label: '--' }, ...employees.map((e) => ({ value: e.id, label: e.name }))],
    [employees]
  );
  // Role & Permission roles (org matrix). Stored as the employee's intended role
  // and applied to their login when they accept their invite — set it regardless
  // of whether they'll log in.
  const roleOptions = useMemo(
    () => assignableRoles.map((r) => ({ value: r.slug, label: r.name })),
    [assignableRoles]
  );

  return (
    <div>
      {/* Title-only: registers the TopHeader page title, renders no extra band. */}
      <PageHeader
        title={t('employees.addEmployee')}
        leftActions={<BackButton onClick={() => navigate(ROUTES.HR_EMPLOYEES || '/hr/employees')} label={t('employees.title')} />}
      />

      {/* One compact row — mode toggle on the left, actions on the right — so the
          top stays tight instead of stacking an empty header band over the tabs. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {/* Mode toggle: fill the form (auto-invites on save) vs share a self-signup link */}
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
          {[
            { key: 'details', label: t('employeeForm.enterDetails') },
            { key: 'link', label: t('employeeForm.inviteByLink') },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setMode(t.key)}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                mode === t.key ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Actions: three-dot (Create custom field) → Save → Cancel */}
        {mode === 'details' ? (
          <div className="flex items-center gap-2">
            <KebabMenu
              items={[
                {
                  label: t('employeeForm.createCustomField'),
                  onClick: goToCustomFields,
                  icon: (
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                  ),
                },
              ]}
            />
            <Button onClick={handleSave} disabled={saving}>
              {saving ? t('common:actions.loading') : t('common:actions.save')}
            </Button>
            <Button variant="secondary" onClick={() => navigate(ROUTES.HR_EMPLOYEES)}>
              {t('common:actions.cancel')}
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button onClick={handleLinkPrimary} disabled={inviteSending}>
              {inviteSending ? t('common:actions.loading') : inviteLink ? t('employeeForm.copyLink') : t('employeeForm.generateLink')}
            </Button>
            <Button variant="secondary" onClick={() => navigate(ROUTES.HR_EMPLOYEES)}>
              {t('common:actions.cancel')}
            </Button>
          </div>
        )}
      </div>

      {mode === 'link' && (
        <Card className="mb-6">
          <h3 className="text-base font-semibold text-slate-900 mb-1">{t('employeeForm.inviteByLink')}</h3>
          <p className="text-sm text-slate-500 mb-5">
            {t('employeeForm.inviteByLinkBody')}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Select
              label={t('fields.role')}
              id="invite-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              options={[{ value: '', label: t('employeeForm.defaultEmployee') }, ...roleOptions]}
            />
            <Input
              label={t('employeeForm.sendToEmail')}
              id="invite-email"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder={t('employeeForm.sendToPlaceholder')}
            />
            <Select
              label={t('fields.department')}
              id="invite-department"
              value={inviteDepartmentId}
              onChange={(e) => setInviteDepartmentId(e.target.value)}
              options={departmentOptions}
            />
            <Select
              label={t('fields.designation')}
              id="invite-designation"
              value={inviteDesignationId}
              onChange={(e) => setInviteDesignationId(e.target.value)}
              options={designationOptions}
            />
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {t('employeeForm.inviteNote')}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button onClick={handleSendInviteEmail} disabled={inviteSending}>
              {inviteSending ? t('common:actions.loading') : t('employeeForm.sendInviteEmail')}
            </Button>
            <Button variant="secondary" onClick={handleGenerateLink} disabled={inviteSending}>
              {inviteSending ? t('common:actions.loading') : t('employeeForm.generateLink')}
            </Button>
          </div>
          {inviteSent ? (
            <p className="mt-3 text-sm text-emerald-700">{t('employees.inviteSent', { email: inviteEmail.trim() })}</p>
          ) : null}
          {inviteLink ? (
            <div className="mt-4 flex items-center gap-2">
              <Input id="invite-link" type="text" readOnly value={inviteLink} className="flex-1" />
              <Button variant="secondary" size="sm" onClick={handleCopyLink}>
                {linkCopied ? t('employeeForm.copied') : t('employeeForm.copyLink')}
              </Button>
            </div>
          ) : null}
        </Card>
      )}

      {mode === 'details' && (
      <>
      <p className="mb-4 text-sm text-slate-500">
        {t('employeeForm.detailsIntro')}
      </p>
      {/* Basic Information */}
      <Card className="mb-6">
        <h3 className="text-base font-semibold text-slate-900 mb-5">{t('employeeForm.basicInformation')}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {sys.isVisible('employee_id') && (
            <Input label={t('fields.employeeId')} required id="emp-id" value={form.employee_id}
              onChange={(e) => updateField('employee_id', e.target.value)} error={errors.employee_id} />
          )}
          {sys.isVisible('salutation') && (
            <Select label={t('fields.salutation')} id="emp-salutation" value={form.salutation} required={sys.isRequired('salutation')}
              onChange={(e) => updateField('salutation', e.target.value)} options={salutationOpts} error={errors.salutation} />
          )}
          <Input label={t('fields.employeeName')} required id="emp-name" value={form.name}
            onChange={(e) => updateField('name', e.target.value)} error={errors.name}
            placeholder={t('employeeForm.namePlaceholder')} />
          <Input label={t('fields.email')} required id="emp-email" type="email" value={form.email}
            onChange={(e) => updateField('email', e.target.value)} error={errors.email}
            placeholder={t('employeeForm.emailPlaceholder')} />
          {sys.isVisible('date_of_birth') && (
            <Input label={t('fields.dateOfBirth')} id="emp-dob" type="date" value={form.date_of_birth} required={sys.isRequired('date_of_birth')}
              onChange={(e) => updateField('date_of_birth', e.target.value)} error={errors.date_of_birth} />
          )}
          {sys.isVisible('designation_id') && (
            <Select label={t('fields.designation')} required id="emp-designation" value={form.designation_id}
              onChange={(e) => updateField('designation_id', e.target.value)} error={errors.designation_id}
              options={designationOptions} />
          )}
          {sys.isVisible('department_id') && (
            <Select label={t('fields.department')} required id="emp-department" value={form.department_id}
              onChange={(e) => updateField('department_id', e.target.value)} error={errors.department_id}
              options={departmentOptions} />
          )}
        </div>
      </Card>

      {/* Personal / Contact */}
      <Card className="mb-6">
        <h3 className="text-base font-semibold text-slate-900 mb-5">{t('employeeForm.personalContact')}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {sys.isVisible('country') && (
            <Select label={t('fields.country')} id="emp-country" value={form.country} required={sys.isRequired('country')}
              onChange={(e) => handleCountryChange(e.target.value)} options={COUNTRY_OPTIONS}
              error={errors.country} searchable placeholder={t('employeeForm.selectCountry')} />
          )}
          {sys.isVisible('mobile') && (
            <Input label={t('fields.mobile')} id="emp-mobile" type="tel" value={form.mobile} required={sys.isRequired('mobile')}
              onChange={(e) => updateField('mobile', e.target.value)} error={errors.mobile} placeholder={t('employeeForm.mobilePlaceholder')} />
          )}
          {sys.isVisible('gender') && (
            <Select label={t('fields.gender')} id="emp-gender" value={form.gender} required={sys.isRequired('gender')}
              onChange={(e) => updateField('gender', e.target.value)} options={genderOpts} error={errors.gender} />
          )}
          {sys.isVisible('joining_date') && (
            <Input label={t('fields.joiningDate')} required={sys.isRequired('joining_date')} id="emp-joining" type="date" value={form.joining_date}
              onChange={(e) => updateField('joining_date', e.target.value)} error={errors.joining_date} />
          )}
          {sys.isVisible('reporting_to') && (
            <Select label={t('fields.reportingTo')} id="emp-reporting" value={form.reporting_to} required={sys.isRequired('reporting_to')}
              onChange={(e) => updateField('reporting_to', e.target.value)}
              options={reportingOptions} error={errors.reporting_to} />
          )}
          {sys.isVisible('language') && (
            <Select label={t('fields.language')} id="emp-lang" value={form.language} required={sys.isRequired('language')}
              onChange={(e) => updateField('language', e.target.value)} options={langOpts} error={errors.language} />
          )}
          {sys.isVisible('marital_status') && (
            <Select label={t('fields.maritalStatus')} id="emp-marital" value={form.marital_status} required={sys.isRequired('marital_status')}
              onChange={(e) => updateField('marital_status', e.target.value)} options={maritalOpts} error={errors.marital_status} />
          )}
          {sys.isVisible('employment_type') && (
            <Select label={t('fields.employmentType')} id="emp-type" value={form.employment_type} required={sys.isRequired('employment_type')}
              onChange={(e) => updateField('employment_type', e.target.value)} options={empTypeOpts} error={errors.employment_type} />
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
          {sys.isVisible('address') && (
            <Textarea label={t('fields.address')} id="emp-address" rows={3} value={form.address} required={sys.isRequired('address')}
              onChange={(e) => updateField('address', e.target.value)} error={errors.address}
              placeholder={t('employeeForm.addressPlaceholder')} />
          )}
          {sys.isVisible('about') && (
            <Textarea label={t('fields.about')} id="emp-about" rows={3} value={form.about} required={sys.isRequired('about')}
              onChange={(e) => updateField('about', e.target.value)} error={errors.about}
              placeholder={t('employeeForm.aboutPlaceholder')} />
          )}
        </div>
      </Card>

      {/* Employment Settings */}
      <Card className="mb-6">
        <h3 className="text-base font-semibold text-slate-900 mb-5">{t('employeeForm.employmentSettings')}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div>
            <Select label={t('fields.role')} id="emp-role" value={form.user_role || ''}
              onChange={(e) => updateField('user_role', e.target.value)} options={roleOptions}
              placeholder={t('employeeForm.selectRole')} />
            <p className="mt-1 text-[11px] text-slate-400">{t('employeeForm.appliedOnLogin')}</p>
          </div>
          {sys.isVisible('login_allowed') && (
            <div>
              <label className="block text-sm font-medium text-slate-900 mb-2">{t('employeeForm.loginAllowed')}</label>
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
          )}
          <div>
            <label className="block text-sm font-medium text-slate-900 mb-2">{t('employeeForm.receiveNotifications')}</label>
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
          {sys.isVisible('hourly_rate') && (
            <Input label={t('fields.hourlyRate')} id="emp-rate" type="number" value={form.hourly_rate} required={sys.isRequired('hourly_rate')}
              onChange={(e) => updateField('hourly_rate', e.target.value)} error={errors.hourly_rate} placeholder="0.00" />
          )}
          {sys.isVisible('skills') && (
            <Input label={t('fields.skills')} id="emp-skills" value={form.skills} required={sys.isRequired('skills')}
              onChange={(e) => updateField('skills', e.target.value)} error={errors.skills} placeholder={t('employeeForm.skillsPlaceholder')} />
          )}
          {sys.isVisible('probation_end_date') && (
            <Input label={t('fields.probationEndDate')} id="emp-probation" type="date" value={form.probation_end_date} required={sys.isRequired('probation_end_date')}
              onChange={(e) => updateField('probation_end_date', e.target.value)} error={errors.probation_end_date} />
          )}
          <Input label={t('fields.noticePeriodStart')} id="emp-notice-start" type="date" value={form.notice_period_start_date}
            onChange={(e) => updateField('notice_period_start_date', e.target.value)} />
          <Input label={t('fields.noticePeriodEnd')} id="emp-notice-end" type="date" value={form.notice_period_end_date}
            onChange={(e) => updateField('notice_period_end_date', e.target.value)} />
        </div>
        {sys.isVisible('business_address') && (
          <div className="mt-5">
            <Textarea label={t('fields.businessAddress')} id="emp-biz-addr" rows={2} value={form.business_address} required={sys.isRequired('business_address')}
              onChange={(e) => updateField('business_address', e.target.value)} error={errors.business_address}
              placeholder={t('employeeForm.businessAddressPlaceholder')} />
          </div>
        )}
      </Card>

      {/* Custom Fields (org-defined, is_system=false) */}
      <CustomFieldsCard form={form} setForm={setForm} errors={errors} onCreateCustomField={goToCustomFields} />
      </>
      )}

      <ConfirmDialogEl />
    </div>
  );
}

/**
 * Org-defined custom fields for employees (FieldDefinition where is_system=false).
 * Rendered as its own card. When no custom fields exist yet, it shows a hint and a
 * shortcut to define them in Settings instead of an empty card.
 */
function CustomFieldsCard({ form, setForm, errors, onCreateCustomField }) {
  const { t } = useTranslation('hr');
  const { definitions } = useFieldDefinitions('hr_employee');
  const hasCustom = definitions.some((d) => !d.is_system && d.is_visible);

  // The "Create custom field" affordance now lives in the page header's three-dot
  // menu (onCreateCustomField), so this card stays purely informational/data.
  if (!hasCustom) {
    return (
      <Card className="mb-6">
        <h3 className="text-base font-semibold text-slate-900">{t('employeeForm.additionalInformation')}</h3>
        <p className="text-sm text-slate-500">{t('employeeForm.noCustomFields')}</p>
      </Card>
    );
  }

  return (
    <Card className="mb-6">
      <h3 className="text-base font-semibold text-slate-900 mb-5">{t('employeeForm.additionalInformation')}</h3>
      <DynamicFormFields entityType="hr_employee" values={form} onChange={setForm} errors={errors} customOnly />
      <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
        <button
          type="button"
          title={t('employeeForm.createCustomFieldHint')}
          onClick={onCreateCustomField}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-primary-600 transition-colors hover:border-primary-200 hover:bg-primary-50"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          {t('employeeForm.createNewProperty')}
        </button>
      </div>
    </Card>
  );
}
