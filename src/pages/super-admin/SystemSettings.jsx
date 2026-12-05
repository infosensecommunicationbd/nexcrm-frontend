import { useCallback, useEffect, useState } from 'react';
import superAdminService from '../../services/superAdminService';
import { Button, Checkbox, Input, PageHeader, LoadingState, ErrorState } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';

/**
 * System Settings (super-admin). Manages the platform-wide defaults shared by
 * every organization:
 *  - Signup Defaults: Industry + Company Size lists on the signup / Company forms.
 *  - Organization Defaults: the Departments, Designations and Leave Types each
 *    NEW organization is seeded with. Editing only affects orgs created
 *    afterwards — existing orgs keep (and can change) their own.
 */
export default function SystemSettings() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  // Signup defaults
  const [industries, setIndustries] = useState([]);
  const [companySizes, setCompanySizes] = useState([]);
  // Organization seed defaults
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  // Account limits (one login, many organizations)
  const [limits, setLimits] = useState({ max_per_account: 5, paid_plan_required: true });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(false);
  const [confirmApply, setConfirmApply] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [signup, org, lim] = await Promise.all([
        superAdminService.getSignupDefaults(),
        superAdminService.getOrgDefaults(),
        superAdminService.getOrganizationLimits(),
      ]);
      const s = signup.data || {};
      const o = org.data || {};
      setIndustries(s.industries || []);
      setCompanySizes(s.company_sizes || []);
      setDepartments(o.departments || []);
      setDesignations(o.designations || []);
      setLeaveTypes(o.leave_types || []);
      if (lim?.data) setLimits({ max_per_account: lim.data.max_per_account ?? 5, paid_plan_required: !!lim.data.paid_plan_required });
    } catch (err) {
      // Empty editors after a failed load would read as "the platform has no
      // defaults" — show a real error + retry instead.
      setLoadError(getErrorMessage(err, { action: 'load', entity: 'settings' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Keyed lists carry a stable `key` alongside the editable `name`, so a rename
  // propagates in place to managed orgs (new rows send key:null — the server
  // derives one). Trim names and drop blanks.
  const cleanKeyed = (list) =>
    list.map((it) => ({ key: it.key ?? null, name: (it.name || '').trim() })).filter((it) => it.name);

  // Org-defaults payload built from current editor state (blank leave types dropped).
  const buildOrgPayload = () => ({
    departments: cleanKeyed(departments),
    designations: cleanKeyed(designations),
    leave_types: leaveTypes
      .map((t) => ({ ...t, name: (t.name || '').trim() }))
      .filter((t) => t.name)
      .map((t) => ({
        key: t.key ?? null,
        name: t.name,
        max_days_per_year: t.max_days_per_year === '' || t.max_days_per_year == null ? null : Number(t.max_days_per_year),
        is_paid: !!t.is_paid,
        carry_forward: !!t.carry_forward,
        // Round-trip the stored color — omitting it would strip it on save.
        ...(t.color ? { color: t.color } : {}),
      })),
  });

  const limitsPayload = () => ({
    max_per_account: Number(limits.max_per_account),
    paid_plan_required: !!limits.paid_plan_required,
  });

  const validate = (orgPayload) => {
    const max = Number(limits.max_per_account);
    if (!Number.isInteger(max) || max < 1 || max > 100) {
      return t('settings.orgsPerAccountInvalid');
    }
    if (industries.length === 0 || companySizes.length === 0) {
      return t('settings.needIndustryAndSize');
    }
    if (orgPayload.departments.length === 0 || orgPayload.designations.length === 0 || orgPayload.leave_types.length === 0) {
      return t('settings.needDeptDesigLeave');
    }
    return null;
  };

  const handleSave = async () => {
    const orgPayload = buildOrgPayload();
    const msg = validate(orgPayload);
    if (msg) { toast.error(msg); return; }

    setSaving(true);
    try {
      const [signup, org, lim] = await Promise.all([
        superAdminService.updateSignupDefaults({ industries, company_sizes: companySizes }),
        superAdminService.updateOrgDefaults(orgPayload),
        superAdminService.updateOrganizationLimits(limitsPayload()),
      ]);
      const s = signup.data || {};
      const o = org.data || {};
      setIndustries(s.industries || industries);
      setCompanySizes(s.company_sizes || companySizes);
      setDepartments(o.departments || departments);
      setDesignations(o.designations || designations);
      setLeaveTypes(o.leave_types || orgPayload.leave_types);
      if (lim?.data) setLimits({ max_per_account: lim.data.max_per_account, paid_plan_required: !!lim.data.paid_plan_required });
      toast.success(org?.message || t('settings.defaultsSaved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'settings' }));
    } finally {
      setSaving(false);
    }
  };

  // Save the current org defaults, then backfill them into every existing org
  // (additive only — nothing is removed or overwritten).
  const applyToExisting = async () => {
    const orgPayload = buildOrgPayload();
    const msg = validate(orgPayload);
    if (msg) { toast.error(msg); setConfirmApply(false); return; }

    setApplying(true);
    try {
      // "Sync now" saves first — BOTH panels, exactly like Save Changes does.
      const [signup, org] = await Promise.all([
        superAdminService.updateSignupDefaults({ industries, company_sizes: companySizes }),
        superAdminService.updateOrgDefaults(orgPayload),
      ]);
      // Rehydrate from the normalized response so new rows pick up their
      // server-derived keys (else a later rename would duplicate them).
      const s = signup.data || {};
      const o = org.data || {};
      setIndustries(s.industries || industries);
      setCompanySizes(s.company_sizes || companySizes);
      setDepartments(o.departments || departments);
      setDesignations(o.designations || designations);
      setLeaveTypes(o.leave_types || orgPayload.leave_types);
      const res = await superAdminService.applyOrgDefaults();
      setConfirmApply(false);
      toast.success(res.message || t('settings.defaultsApplied'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'apply', entity: 'defaults' }));
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('settings.pageTitle')}
        description={t('settings.pageDesc')}
        actions={
          <Button type="button" variant="primary" onClick={handleSave} disabled={saving || loading || !!loadError}>
            {saving ? t('shared.saving') : t('settings.saveChanges')}
          </Button>
        }
      />

      {loading ? (
        <LoadingState message={t('shared.loading')} className="py-12" spinnerClassName="h-8 w-8" />
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : (
        <>
          {/* Signup Defaults */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-lg font-semibold text-slate-900">{t('settings.signupDefaults')}</h3>
            <p className="mt-1 text-sm text-slate-500">
              {t('settings.signupDefaultsDesc')}
            </p>
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <ListEditor title={t('settings.industries')} items={industries} onChange={setIndustries} placeholder={t('settings.addIndustryPlaceholder')} />
              <ListEditor title={t('settings.companySizes')} items={companySizes} onChange={setCompanySizes} placeholder={t('settings.addSizePlaceholder')} />
            </div>
          </div>

          {/* Account Limits — one login, many organizations */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-lg font-semibold text-slate-900">{t('settings.accountLimits')}</h3>
            <p className="mt-1 text-sm text-slate-500">
              {t('settings.accountLimitsDesc')}
            </p>
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Input
                label={t('settings.orgsPerAccount')}
                id="limits_max_per_account"
                name="max_per_account"
                type="number"
                min={1}
                max={100}
                value={limits.max_per_account}
                onChange={(e) => setLimits({ ...limits, max_per_account: e.target.value })}
              />
              <div className="flex items-end pb-2">
                <label htmlFor="limits_paid_plan_required" className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
                  <Checkbox
                    id="limits_paid_plan_required"
                    name="paid_plan_required"
                    aria-label={t('settings.paidPlanRequired')}
                    checked={!!limits.paid_plan_required}
                    onChange={(e) => setLimits({ ...limits, paid_plan_required: !!e.target.checked })}
                  />
                  <span>{t('settings.paidPlanRequired')}</span>
                </label>
              </div>
            </div>
          </div>

          {/* Organization Defaults */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-lg font-semibold text-slate-900">{t('settings.orgDefaults')}</h3>
            <p className="mt-1 text-sm text-slate-500">
              {t('settings.orgDefaultsDesc1')}{' '}
              <span className="font-medium text-slate-900">{t('settings.orgDefaultsDescBold1')}</span>{' '}
              {t('settings.orgDefaultsDesc2')}{' '}
              <span className="font-medium text-slate-900">{t('settings.orgDefaultsDescBold2')}</span>{' '}
              {t('settings.orgDefaultsDesc3')}
            </p>

            {/* Manual re-sync into every managed org */}
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
              {confirmApply ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-slate-600">
                    {t('settings.resyncPrompt1')}{' '}
                    <span className="font-semibold text-slate-900">{t('settings.resyncPromptBold')}</span>{' '}
                    {t('settings.resyncPrompt2')}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="primary" size="sm" onClick={applyToExisting} disabled={applying}>
                      {applying ? t('settings.syncing') : t('settings.syncNow')}
                    </Button>
                    <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmApply(false)} disabled={applying}>
                      {tc('actions.cancel')}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-slate-500">
                    {t('settings.resyncHint')}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmApply(true)}
                    disabled={saving || applying}
                    className="gap-2"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5 7.5 3m0 0L12 7.5M7.5 3v13.5m13.5 0L16.5 21m0 0L12 16.5m4.5 4.5V7.5" />
                    </svg>
                    {t('settings.syncAllNow')}
                  </Button>
                </div>
              )}
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <KeyedListEditor title={t('settings.departments')} items={departments} onChange={setDepartments} placeholder={t('settings.addDepartmentPlaceholder')} />
              <KeyedListEditor title={t('settings.designations')} items={designations} onChange={setDesignations} placeholder={t('settings.addDesignationPlaceholder')} />
            </div>
            <div className="mt-6">
              <LeaveTypesEditor items={leaveTypes} onChange={setLeaveTypes} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function ListEditor({ title, items, onChange, placeholder }) {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const [draft, setDraft] = useState('');

  const add = () => {
    const value = draft.trim();
    if (!value) return;
    const exists = items.some((i) => i.toLowerCase() === value.toLowerCase());
    if (!exists) onChange([...items, value]);
    setDraft('');
  };

  const remove = (index) => {
    onChange(items.filter((_, i) => i !== index));
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-600">{title}</h4>
        <span className="text-xs text-slate-400">{t('settings.itemsCount', { count: items.length })}</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {items.length === 0 ? (
          <p className="text-sm text-slate-400">{t('settings.noItems')}</p>
        ) : (
          items.map((item, index) => (
            <span
              key={`${item}-${index}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700"
            >
              {item}
              <button
                type="button"
                onClick={() => remove(index)}
                aria-label={t('settings.removeItem', { item })}
                className="text-slate-400 transition-colors hover:text-red-500"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </span>
          ))
        )}
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={t('settings.addTo', { title })}
          className="flex-1"
        />
        <Button type="button" variant="secondary" onClick={add} className="gap-1">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          {tc('actions.add')}
        </Button>
      </div>
    </div>
  );
}

/**
 * Editable keyed list for Departments / Designations. Each row keeps a stable
 * `key` (preserved across renames so the backend can propagate a rename in place
 * to managed orgs); new rows carry key:null and the server derives one.
 */
function KeyedListEditor({ title, items, onChange, placeholder }) {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const [draft, setDraft] = useState('');

  const add = () => {
    const value = draft.trim();
    if (!value) return;
    const exists = items.some((i) => (i.name || '').toLowerCase() === value.toLowerCase());
    if (!exists) onChange([...items, { key: null, name: value }]);
    setDraft('');
  };

  const rename = (index, name) => onChange(items.map((it, i) => (i === index ? { ...it, name } : it)));
  const remove = (index) => onChange(items.filter((_, i) => i !== index));
  const onKeyDown = (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-600">{title}</h4>
        <span className="text-xs text-slate-400">{t('settings.itemsCount', { count: items.length })}</span>
      </div>

      <div className="space-y-2">
        {items.length === 0 ? (
          <p className="text-sm text-slate-400">{t('settings.noItems')}</p>
        ) : (
          items.map((item, index) => (
            <div key={item.key ?? `new-${index}`} className="flex items-center gap-2">
              <Input
                type="text"
                value={item.name}
                onChange={(e) => rename(index, e.target.value)}
                aria-label={t('settings.listName', { title })}
                className="flex-1"
              />
              <button
                type="button"
                onClick={() => remove(index)}
                aria-label={t('settings.removeNamed', { name: item.name })}
                className="shrink-0 rounded-lg border border-slate-300 p-2 text-slate-400 transition-colors hover:border-red-300 hover:text-red-500"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))
        )}
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={t('settings.addTo', { title })}
          className="flex-1"
        />
        <Button type="button" variant="secondary" onClick={add} className="gap-1">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          {tc('actions.add')}
        </Button>
      </div>
    </div>
  );
}

function LeaveTypesEditor({ items, onChange }) {
  const { t } = useTranslation('admin');
  const update = (index, patch) => {
    onChange(items.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  };
  const remove = (index) => onChange(items.filter((_, i) => i !== index));
  const add = () => onChange([
    ...items,
    { key: null, name: '', max_days_per_year: null, is_paid: true, carry_forward: false },
  ]);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-slate-600">{t('settings.leaveTypes')}</h4>
        <span className="text-xs text-slate-400">{t('settings.typesCount', { count: items.length })}</span>
      </div>

      {/* Header row (md+) */}
      <div className="mb-1 hidden grid-cols-12 gap-2 px-1 text-[11px] font-medium uppercase tracking-wide text-slate-400 md:grid">
        <span className="col-span-5">{t('settings.leaveName')}</span>
        <span className="col-span-3">{t('settings.leaveDays')}</span>
        <span className="col-span-2 text-center">{t('settings.leavePaid')}</span>
        <span className="col-span-1 text-center">{t('settings.leaveCarry')}</span>
        <span className="col-span-1" />
      </div>

      <div className="space-y-2">
        {items.length === 0 ? (
          <p className="text-sm text-slate-400">{t('settings.noLeaveTypes')}</p>
        ) : (
          items.map((leaveType, index) => (
            <div key={leaveType.key ?? `new-${index}`} className="grid grid-cols-12 items-center gap-2">
              <Input
                type="text"
                value={leaveType.name}
                onChange={(e) => update(index, { name: e.target.value })}
                placeholder={t('settings.leaveNamePlaceholder')}
                aria-label={t('settings.leaveTypeName')}
                className="col-span-12 md:col-span-5"
              />
              <Input
                type="number"
                min="0"
                max="366"
                value={leaveType.max_days_per_year ?? ''}
                onChange={(e) => update(index, { max_days_per_year: e.target.value === '' ? null : Number(e.target.value) })}
                placeholder={t('settings.unlimited')}
                aria-label={t('settings.daysPerYear')}
                className="col-span-4 md:col-span-3"
              />
              <label className="col-span-4 flex items-center justify-center gap-1.5 text-xs text-slate-600 md:col-span-2">
                <Checkbox
                  checked={!!leaveType.is_paid}
                  onChange={(e) => update(index, { is_paid: e.target.checked })}
                  aria-label={t('settings.paidLeave')}
                />
                <span className="md:hidden">{t('settings.leavePaid')}</span>
              </label>
              <label className="col-span-3 flex items-center justify-center gap-1.5 text-xs text-slate-600 md:col-span-1">
                <Checkbox
                  checked={!!leaveType.carry_forward}
                  onChange={(e) => update(index, { carry_forward: e.target.checked })}
                  aria-label={t('settings.carryForward')}
                />
                <span className="md:hidden">{t('settings.leaveCarry')}</span>
              </label>
              <div className="col-span-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => remove(index)}
                  aria-label={t('settings.removeLeaveType')}
                  className="text-slate-400 transition-colors hover:text-red-500"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                  </svg>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="mt-4">
        <Button type="button" variant="secondary" onClick={add} className="gap-1">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          {t('settings.addLeaveType')}
        </Button>
        <p className="mt-2 text-xs text-slate-400">{t('settings.leaveHint')}</p>
      </div>
    </div>
  );
}
