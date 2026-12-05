import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import Checkbox from '../../components/ui/Checkbox';
import LoadingState from '../../components/ui/LoadingState';
import ErrorState from '../../components/ui/ErrorState';
import hrService from '../../services/hrService';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../utils/apiError';
import { useRegisterSettingsSave } from './settingsSaveContext';

/**
 * Org-wide leave-quota DEFAULTS. A generic per-leave-type allocation that applies
 * to every employee, with optional overrides by Designation and by People Group.
 * Saved via the shared Settings header Save button; a separate "Apply to all
 * employees" action materializes the rows for a chosen year.
 */
export default function LeaveQuotaDefaultsPanel() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [loading, setLoading] = useState(true);
  // Inline-only: the blocking load-failure (drives an early return). Save/apply
  // feedback goes through the global toast.
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [leaveTypes, setLeaveTypes] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [groups, setGroups] = useState([]);

  const [globalDays, setGlobalDays] = useState({}); // { slug: value }
  const [desigOverrides, setDesigOverrides] = useState({}); // { id: { slug: value } }
  const [groupOverrides, setGroupOverrides] = useState({}); // { id: { slug: value } }
  const [strategy, setStrategy] = useState('max');

  // Apply-to-all controls.
  const currentYear = new Date().getFullYear();
  const [applyYear, setApplyYear] = useState(currentYear);
  const [applyOverwrite, setApplyOverwrite] = useState(false);
  const [applying, setApplying] = useState(false);

  const toStr = (map) =>
    Object.fromEntries(Object.entries(map || {}).map(([k, v]) => [k, v === null || v === undefined ? '' : String(v)]));

  const seed = (data) => {
    const policy = data?.policy || {};
    setLeaveTypes(data?.leave_types || []);
    setDesignations(data?.designations || []);
    setGroups(data?.groups || []);
    setGlobalDays(toStr(policy.global));
    setDesigOverrides(Object.fromEntries(Object.entries(policy.designations || {}).map(([id, m]) => [id, toStr(m)])));
    setGroupOverrides(Object.fromEntries(Object.entries(policy.groups || {}).map(([id, m]) => [id, toStr(m)])));
    setStrategy(policy.multi_group_strategy || 'max');
  };

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    return hrService
      .getLeaveQuotaDefaults()
      .then((res) => seed(res.data))
      .catch((err) => setError(getErrorMessage(err, { action: 'load', entity: 'leave quota defaults' })))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); }, [load]);

  const designationName = useMemo(
    () => Object.fromEntries(designations.map((d) => [String(d.id), d.name])),
    [designations]
  );
  const groupName = useMemo(
    () => Object.fromEntries(groups.map((g) => [String(g.id), g.name])),
    [groups]
  );

  const buildPayload = () => {
    const clean = (map) =>
      Object.fromEntries(
        Object.entries(map || {})
          .filter(([, v]) => v !== '' && v !== null && v !== undefined && !Number.isNaN(Number(v)))
          .map(([k, v]) => [k, Number(v)])
      );
    const cleanNested = (nested) =>
      Object.fromEntries(
        Object.entries(nested || {})
          .map(([id, m]) => [id, clean(m)])
          .filter(([, m]) => Object.keys(m).length > 0)
      );
    return {
      global: clean(globalDays),
      designations: cleanNested(desigOverrides),
      groups: cleanNested(groupOverrides),
      multi_group_strategy: strategy,
    };
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await hrService.saveLeaveQuotaDefaults(buildPayload());
      seed(res.data);
      toast.success(t('leaveQuota.saved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'leave quota defaults' }));
    } finally {
      setSaving(false);
    }
  };

  useRegisterSettingsSave(handleSave, { saving });

  const handleApply = async () => {
    const ok = await confirm(applyOverwrite
      ? {
          title: t('leaveQuota.overwriteTitle'),
          message: t('leaveQuota.overwriteMessage', { year: applyYear }),
          confirmLabel: t('leaveQuota.overwrite'),
          variant: 'danger',
          requireText: false,
        }
      : {
          title: t('leaveQuota.applyTitle'),
          message: t('leaveQuota.applyMessage', { year: applyYear }),
          confirmLabel: t('common:actions.apply'),
          variant: 'info',
        });
    if (!ok) return;
    setApplying(true);
    try {
      const res = await hrService.applyLeaveQuotaDefaults({ year: applyYear, overwrite: applyOverwrite });
      const r = res.data || {};
      toast.success(t('leaveQuota.appliedResult', { employees: r.employees ?? 0, year: applyYear, created: r.created ?? 0, updated: r.updated ?? 0, skipped: r.skipped ?? 0 }));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('leaveQuota.applyFailed') }));
    } finally {
      setApplying(false);
    }
  };

  // ── Override add/remove helpers ──
  const addOverride = (kind, id) => {
    if (!id) return;
    if (kind === 'designation') setDesigOverrides((o) => ({ ...o, [id]: o[id] || {} }));
    else setGroupOverrides((o) => ({ ...o, [id]: o[id] || {} }));
  };
  const removeOverride = async (kind, id, name) => {
    const ok = await confirm({
      title: t('leaveQuota.removeOverrideTitle'),
      message: t('leaveQuota.removeOverrideMessage', { kind: t(`leaveQuota.kind.${kind}`), name: name || `#${id}` }),
      confirmLabel: t('common:actions.remove'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    if (kind === 'designation') setDesigOverrides((o) => { const n = { ...o }; delete n[id]; return n; });
    else setGroupOverrides((o) => { const n = { ...o }; delete n[id]; return n; });
  };
  const setOverrideValue = (kind, id, slug, value) => {
    const setter = kind === 'designation' ? setDesigOverrides : setGroupOverrides;
    setter((o) => ({ ...o, [id]: { ...(o[id] || {}), [slug]: value } }));
  };

  const numInput = (value, onChange, ariaLabel) => (
    <input
      type="number"
      min="0"
      step="0.5"
      aria-label={ariaLabel}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      className="w-20 rounded-md border border-slate-200 px-2 py-1 text-sm text-slate-700 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
    />
  );

  if (loading) return <LoadingState message={t('leaveQuota.loading')} className="py-16" spinnerClassName="h-8 w-8" />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const renderOverrideCards = (kind, overrides, nameMap, addOptions) => (
    <div className="space-y-3">
      {Object.entries(overrides).map(([id, map]) => (
        <div key={id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">{nameMap[id] || `#${id}`}</p>
            <Button
              variant="danger"
              size="sm"
              onClick={() => removeOverride(kind, id, nameMap[id])}
            >
              {t('common:actions.remove')}
            </Button>
          </div>
          <div className="flex flex-wrap gap-3">
            {leaveTypes.map((lt) => (
              <label key={lt.slug} className="flex items-center gap-1.5 text-xs text-slate-600">
                <span className="w-24 truncate" title={lt.name}>{lt.name}</span>
                {numInput(map[lt.slug], (v) => setOverrideValue(kind, id, lt.slug, v), t('leaveQuota.daysAria', { name: nameMap[id] || `#${id}`, leaveType: lt.name }))}
              </label>
            ))}
          </div>
        </div>
      ))}
      <div className="w-72">
        <Select
          id={`add-${kind}-override`}
          value=""
          onChange={(e) => addOverride(kind, e.target.value)}
          placeholder={t('leaveQuota.addOverride', { kind: t(`leaveQuota.kind.${kind}`) })}
          options={[
            { value: '', label: t('leaveQuota.addOverride', { kind: t(`leaveQuota.kind.${kind}`) }) },
            ...addOptions
              .filter((o) => !overrides[String(o.value)])
              .map((o) => ({ value: String(o.value), label: o.label })),
          ]}
        />
      </div>
    </div>
  );

  return (
    <div className="w-full space-y-4">
      <ConfirmDialogEl />
      {leaveTypes.length === 0 && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
          {t('leaveQuota.noLeaveTypes')}
        </p>
      )}

      {/* Global defaults */}
      <section>
        <h3 className="text-sm font-semibold text-slate-900">{t('leaveQuota.globalTitle')}</h3>
        <p className="mt-0.5 text-xs text-slate-500">{t('leaveQuota.globalDescription')}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          {leaveTypes.map((lt) => (
            <label key={lt.slug} className="flex items-center gap-1.5 text-sm text-slate-700">
              <span className="w-28 truncate" title={lt.name}>{lt.name}</span>
              {numInput(globalDays[lt.slug], (v) => setGlobalDays((g) => ({ ...g, [lt.slug]: v })), t('leaveQuota.defaultDaysAria', { leaveType: lt.name }))}
            </label>
          ))}
        </div>
      </section>

      {/* Designation overrides */}
      <section>
        <h3 className="text-sm font-semibold text-slate-900">{t('leaveQuota.designationTitle')}</h3>
        <p className="mt-0.5 mb-3 text-xs text-slate-500">{t('leaveQuota.designationDescription')}</p>
        {renderOverrideCards('designation', desigOverrides, designationName, designations.map((d) => ({ value: d.id, label: d.name })))}
      </section>

      {/* Group overrides */}
      <section>
        <h3 className="text-sm font-semibold text-slate-900">{t('leaveQuota.groupTitle')}</h3>
        <p className="mt-0.5 mb-3 text-xs text-slate-500">
          {t('leaveQuota.groupDescription')}
        </p>
        {renderOverrideCards('group', groupOverrides, groupName, groups.map((g) => ({ value: g.id, label: `${g.name} (${g.members_count ?? 0})` })))}
        <div className="mt-3 w-72">
          <Select
            label={t('leaveQuota.strategyLabel')}
            id="multi-group-strategy"
            value={strategy}
            onChange={(e) => setStrategy(e.target.value)}
            options={[
              { value: 'max', label: t('leaveQuota.strategyMax') },
              { value: 'min', label: t('leaveQuota.strategyMin') },
              { value: 'first', label: t('leaveQuota.strategyFirst') },
            ]}
          />
        </div>
      </section>

      {/* Apply to all */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        <h3 className="text-sm font-semibold text-slate-900">{t('leaveQuota.applySectionTitle')}</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {t('leaveQuota.applySectionDescription')}
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Select
            label={t('leaveQuota.year')}
            id="apply-year"
            value={applyYear}
            onChange={(e) => setApplyYear(Number(e.target.value))}
            options={[currentYear - 1, currentYear, currentYear + 1].map((y) => ({ value: y, label: String(y) }))}
          />
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-600">
            <Checkbox
              checked={applyOverwrite}
              onChange={(e) => setApplyOverwrite(e.target.checked)}
              aria-label={t('leaveQuota.overwriteAllocations')}
            />
            {t('leaveQuota.overwriteAllocations')}
          </label>
          <Button variant="secondary" onClick={handleApply} disabled={applying} className="mb-0.5">
            {applying ? t('leaveQuota.applying') : t('leaveQuota.applyButton')}
          </Button>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">{t('leaveQuota.usedDaysNote')}</p>
      </section>
    </div>
  );
}
