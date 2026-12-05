import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Tooltip from '../../components/ui/Tooltip';
import Toggle from '../../components/ui/Toggle';
import LoadingState from '../../components/ui/LoadingState';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { created, updated, deleted } from '../../constants/messages';
import hrService from '../../services/hrService';
import HrDefaultsModeBar, { DefaultBadge } from './HrDefaultsModeBar';

const SUB_TABS = [
  { key: 'types', labelKey: 'leaves.typesTab' },
  { key: 'general', labelKey: 'nav.items.leavesGeneral' },
  { key: 'archived', labelKey: 'nav.items.leavesArchived' },
];

const DEFAULT_GENERAL = {
  count_from: 'year_start', // 'joining' | 'year_start'
  year_start_month: 'January',
  reporting_manager_can: 'Pre-Approve',
};

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

function loadState(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch { return fallback; }
}
function saveState(key, value) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

// The backend stores only an ANNUAL figure (`max_days_per_year`) and has no
// allotment-type column, so a "monthly" leave type is persisted as count×12.
// We remember the per-record allotment choice client-side (keyed by id) so the
// edit form can rehydrate as monthly (annual÷12) instead of re-multiplying on
// every save. Absent/unknown ⇒ treat as yearly (the stored value is annual).
const ALLOTMENT_MAP_KEY = 'hr.leave_type_allotment';
function loadAllotmentType(id) {
  if (!id) return null;
  const map = loadState(ALLOTMENT_MAP_KEY, {});
  return map?.[id] || null;
}
function saveAllotmentType(id, type) {
  if (!id) return;
  const map = loadState(ALLOTMENT_MAP_KEY, {});
  saveState(ALLOTMENT_MAP_KEY, { ...map, [id]: type });
}

// Platform-synced leave types (HrDefaultsReconciler) store Tailwind palette
// TOKENS as color ('emerald', 'rose', …), not hex. Map them so the swatch
// renders and the edit form hydrates a valid hex the color input accepts.
const PALETTE_TOKEN_HEX = {
  emerald: '#10b981', rose: '#f43f5e', sky: '#0ea5e9', amber: '#f59e0b',
  violet: '#8b5cf6', slate: '#64748b', indigo: '#6366f1', teal: '#14b8a6',
};
function colorToHex(color) {
  if (!color) return '#64748b';
  if (/^#[0-9A-Fa-f]{6}$/.test(color)) return color;
  return PALETTE_TOKEN_HEX[color] || '#64748b';
}

/* -------------------- Leave Type Form Modal -------------------- */
const EMPTY_LEAVE_TYPE = {
  name: '',
  color: '#16813D',
  allotment_type: 'monthly', // 'monthly' | 'yearly'
  leaves_count: 0,
  is_paid: true,
  carry_forward: false,
  is_active: true,
};

const MODAL_TABS = [
  { key: 'general', labelKey: 'leaves.tabGeneral' },
  { key: 'entitlement', labelKey: 'leaves.tabEntitlement' },
  { key: 'applicability', labelKey: 'leaves.tabApplicability' },
];

function HelpIcon({ title }) {
  return (
    <span
      title={title}
      className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-slate-300 bg-white text-[10px] font-semibold text-slate-500"
    >
      ?
    </span>
  );
}

function LeaveTypeFormModal({ open, initial, onClose, onSave, saving }) {
  const { t } = useTranslation('settings');
  const mapInitial = (src) => {
    if (!src) return { ...EMPTY_LEAVE_TYPE };
    // The server only stores an annual figure. Recover the original allotment
    // choice from the client-side map; if it was "monthly", divide the annual
    // figure back to a per-month count so save→edit→save is stable (the inverse
    // of the ×12 applied in submit()). Default to "yearly" (show the annual value).
    const annual = src.max_days_per_year ?? 0;
    const allotment = loadAllotmentType(src.id) === 'monthly' ? 'monthly' : 'yearly';
    return {
      ...EMPTY_LEAVE_TYPE,
      name: src.name || '',
      color: src.color ? colorToHex(src.color) : '#16813D',
      allotment_type: allotment,
      leaves_count: allotment === 'monthly' ? Math.round(annual / 12) : annual,
      is_paid: !!src.is_paid,
      carry_forward: !!src.carry_forward,
      is_active: src.is_active !== false,
    };
  };

  const [form, setForm] = useState(() => mapInitial(initial));
  const [activeInnerTab, setActiveInnerTab] = useState('general');
  const [err, setErr] = useState(null);

  useEffect(() => {
    setForm(mapInitial(initial));
    setActiveInnerTab('general');
    setErr(null);
  }, [initial, open]);

  if (!open) return null;

  const submit = async () => {
    if (!form.name.trim()) { setErr(t('leaves.typeRequired')); setActiveInnerTab('general'); return; }
    if (!form.color || !/^#[0-9A-Fa-f]{6}$/.test(form.color)) { setErr(t('leaves.colorRequired')); setActiveInnerTab('general'); return; }
    const count = Number(form.leaves_count) || 0;
    const payload = {
      name: form.name.trim(),
      color: form.color,
      is_paid: form.is_paid,
      carry_forward: form.carry_forward,
      is_active: form.is_active,
      // Backend currently only persists yearly total — convert monthly input to an annual figure.
      max_days_per_year: form.allotment_type === 'monthly' ? count * 12 : count,
    };
    try {
      // `payload` carries only server fields; the allotment_type is passed
      // separately so the parent can persist it client-side (the server has no
      // column for it) without it ever reaching the API.
      await onSave(payload, form.allotment_type);
    } catch (e) {
      const fieldErrs = getFieldErrors(e);
      const firstField = Object.values(fieldErrs)[0];
      setErr(firstField || getErrorMessage(e, { action: 'save', entity: 'leave type' }));
      setActiveInnerTab('general');
    }
  };

  const renderTabs = () => (
    <div className="mb-5 border-b border-slate-200">
      <div className="flex flex-wrap gap-1">
        {MODAL_TABS.map((tab) => {
          const isActive = activeInnerTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveInnerTab(tab.key)}
              className={`relative px-4 py-2.5 text-sm transition-colors ${
                isActive ? 'font-semibold text-slate-900' : 'font-medium text-slate-500 hover:text-slate-700'
              }`}
            >
              {t(tab.labelKey)}
              {isActive ? <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary-600" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );

  const leavesLabel = form.allotment_type === 'monthly' ? t('leaves.countMonthly') : t('leaves.countYearly');

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      size="xl"
      placement="right"
      title={initial ? t('leaves.editTitle') : t('leaves.addTitle')}
      footer={(
        <div className="flex items-center justify-end gap-3">
          <button type="button" onClick={onClose}
            className="text-sm font-medium text-slate-500 hover:text-slate-700"
          >
            {t('common:actions.cancel')}
          </button>
          <Button onClick={submit} disabled={saving}>
            <span className="inline-flex items-center gap-2">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              {saving ? t('common:actions.saving') : t('common:actions.save')}
            </span>
          </Button>
        </div>
      )}
    >
      {renderTabs()}

      {activeInnerTab === 'general' ? (
        <div className="space-y-4">
          <h4 className="text-base font-semibold text-slate-900">{t('leaves.tabGeneral')}</h4>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label={t('leaves.typeLabel')}
              required
              id="lt-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={t('leaves.typePlaceholder')}
            />

            <Select
              id="lt-allotment"
              label={t('leaves.allotmentType')}
              value={form.allotment_type}
              onChange={(e) => setForm({ ...form, allotment_type: e.target.value })}
              options={[
                { value: 'monthly', label: t('leaves.monthlyType') },
                { value: 'yearly', label: t('leaves.yearlyType') },
              ]}
            />

            <div>
              <label htmlFor="lt-count" className="mb-1 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                {leavesLabel}
                <HelpIcon title={t('leaves.countHelp', { period: t(form.allotment_type === 'monthly' ? 'leaves.periodMonth' : 'leaves.periodYear') })} />
              </label>
              <input
                id="lt-count"
                type="number"
                min={0}
                value={form.leaves_count}
                onChange={(e) => setForm({ ...form, leaves_count: e.target.value === '' ? '' : Number(e.target.value) })}
                className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="lt-paid" className="mb-1 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                {t('leaves.paidStatus')}
                <HelpIcon title={t('leaves.paidStatusHelp')} />
              </label>
              <Select
                id="lt-paid"
                value={form.is_paid ? '1' : '0'}
                onChange={(e) => setForm({ ...form, is_paid: e.target.value === '1' })}
                options={[{ value: '1', label: t('leaves.paid') }, { value: '0', label: t('leaves.unpaid') }]}
              />
              <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
                <Toggle
                  checked={form.is_active !== false}
                  onChange={(val) => setForm({ ...form, is_active: val })}
                  label={t('leaves.active')}
                />
                {t('leaves.active')}
                <HelpIcon title={t('leaves.activeHelp')} />
              </label>
            </div>

            <div>
              <label htmlFor="lt-color" className="mb-1 block text-sm font-medium text-slate-700">
                {t('leaves.colorCode')} <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="lt-color"
                  type="text"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  placeholder="#16813D"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
                <label className="relative h-9 w-9 cursor-pointer overflow-hidden rounded-md border border-slate-200" style={{ backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(form.color) ? form.color : '#e2e8f0' }}>
                  <input
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(form.color) ? form.color : '#16813D'}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    aria-label={t('leaves.pickColor')}
                  />
                </label>
              </div>
            </div>
          </div>

          {err ? <p className="text-xs text-red-600">{err}</p> : null}
        </div>
      ) : null}

      {activeInnerTab === 'entitlement' ? (
        // Placeholder — future implementation will handle leave entitlement rules
        // such as eligibility thresholds, tenure-based accrual, and pro-rata logic.
        <div className="py-8 text-center text-sm text-slate-500">
          {t('leaves.entitlementComingSoon')}
        </div>
      ) : null}

      {activeInnerTab === 'applicability' ? (
        // Placeholder — future implementation will scope this leave type to specific
        // departments, designations, locations, or employee groups.
        <div className="py-8 text-center text-sm text-slate-500">
          {t('leaves.applicabilityComingSoon')}
        </div>
      ) : null}
    </Modal>
  );
}

/* -------------------- Leave Types Table -------------------- */
function LeaveTypeRow({ row, onEdit, onDelete, onRestore, locked = false }) {
  const { t } = useTranslation('settings');
  const paidLabel = row.is_paid ? t('leaves.paid') : t('leaves.unpaid');
  // Real data only: the allotment column reflects the user's saved choice
  // (client-side map, same source the edit modal hydrates from).
  const allotment = loadAllotmentType(row.id) === 'monthly' ? t('leaves.monthly') : t('leaves.yearly');
  return (
    <tr className="text-sm text-slate-700">
      <td className="px-4 py-3">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: colorToHex(row.color) }} />
          <span className="font-medium text-slate-900">{row.name}</span>
          {row.is_system && <DefaultBadge />}
        </span>
      </td>
      <td className="px-4 py-3">{allotment}</td>
      <td className="px-4 py-3">{row.max_days_per_year ?? '--'}</td>
      <td className="px-4 py-3">{paidLabel}</td>
      <td className="px-4 py-3 text-end">
        {locked ? (
          <span className="text-xs text-slate-400">{t('managed')}</span>
        ) : (
          <div className="inline-flex items-center gap-1">
            {onRestore ? (
              <Tooltip title={t('leaves.restore')} description={t('leaves.restoreDescription')}>
                <button type="button" onClick={() => onRestore(row)} className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200" aria-label={t('leaves.restore')}>
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a5 5 0 0 1 0 10H9M3 10l4-4M3 10l4 4" /></svg>
                </button>
              </Tooltip>
            ) : null}
            {onEdit ? (
              <Tooltip title={t('common:actions.edit')} description={t('leaves.editDescription')}>
                <button type="button" onClick={() => onEdit(row)} className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-700" aria-label={t('common:actions.edit')}>
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5m-1.4-9.6a2 2 0 1 1 2.83 2.83L11.83 15.17 8 16l.83-3.83 9.77-9.77z" /></svg>
                </button>
              </Tooltip>
            ) : null}
            <Tooltip title={t('common:actions.delete')} description={t('leaves.deleteDescription')}>
              <button type="button" onClick={() => onDelete(row)} className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200" aria-label={t('common:actions.delete')}>
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0 1 16.138 21H7.862a2 2 0 0 1-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" /></svg>
              </button>
            </Tooltip>
          </div>
        )}
      </td>
    </tr>
  );
}

function LeaveTypesTable({ rows, empty, onEdit, onDelete, onRestore, isLocked }) {
  const { t } = useTranslation('settings');
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-100">
        <thead className="bg-slate-50">
          <tr>
            {[t('leaves.typeLabel'), t('leaves.allotmentType'), t('leaves.count'), t('leaves.paidStatus')].map((h) => (
              <th key={h} className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{h}</th>
            ))}
            <th className="w-24 px-4 py-2 text-end text-xs font-semibold uppercase tracking-wider text-slate-500">{t('columns.action')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-4 py-10">
                <div className="flex flex-col items-center justify-center gap-2 text-sm text-slate-500">
                  <svg className="h-6 w-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                  <span>{empty}</span>
                </div>
              </td>
            </tr>
          ) : rows.map((row) => (
            <LeaveTypeRow key={row.id} row={row} onEdit={onEdit} onDelete={onDelete} onRestore={onRestore} locked={isLocked ? isLocked(row) : false} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------- Tab 1: Leaves Type Settings -------------------- */
function LeavesTypePanel({ leaveTypes, loading, error, reload }) {
  const { t } = useTranslation('settings');
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState(null);

  const loadMode = useCallback(async () => {
    try {
      const res = await hrService.getDefaultsMode();
      setMode(res.data?.leave_types || null);
    } catch { /* non-fatal — banner just won't show */ }
  }, []);

  useEffect(() => { loadMode(); }, [loadMode]);

  const onModeChanged = useCallback(async () => {
    await Promise.all([reload(), loadMode()]);
  }, [reload, loadMode]);

  const isLocked = (row) => Boolean(mode?.use_defaults && row.is_system);

  const activeRows = useMemo(() => leaveTypes.filter((t) => t.is_active), [leaveTypes]);

  const openCreate = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (row) => { setEditing(row); setModalOpen(true); };

  // `allotmentType` is the modal's monthly/yearly choice — persisted client-side
  // (the server has no column for it) so the edit form can rehydrate correctly.
  // Errors are re-thrown so the modal can surface per-field 422 messages.
  const handleSave = async (form, allotmentType) => {
    setSaving(true);
    try {
      if (editing) {
        await hrService.updateLeaveType(editing.id, form);
        saveAllotmentType(editing.id, allotmentType);
        toast.success(updated(t('leaves.entity')));
      } else {
        const res = await hrService.createLeaveType(form);
        saveAllotmentType(res?.data?.id, allotmentType);
        toast.success(created(t('leaves.entity')));
      }
      setModalOpen(false);
      await reload();
    } catch (err) {
      throw err;
    } finally { setSaving(false); }
  };

  const handleDelete = async (row) => {
    if (!row) return;
    const ok = await confirm({
      title: t('leaves.deleteTitle'),
      message: t('leaves.deleteMessage', { name: row.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await hrService.deleteLeaveType(row.id);
      toast.success(deleted(t('leaves.entity')));
      await reload();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'leave type' }));
    }
  };

  return (
    <div className="space-y-4">
      {mode && (
        <HrDefaultsModeBar
          type="leave-types"
          useDefaults={mode.use_defaults}
          systemCount={mode.system_count}
          customCount={mode.custom_count}
          noun={t('leaves.noun')}
          onChanged={onModeChanged}
        />
      )}

      <Tooltip title={t('leaves.addTitle')} description={t('leaves.addDescription')}>
        <span className="inline-flex">
          <Button onClick={openCreate}>
            <span className="inline-flex items-center gap-1.5">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              {t('leaves.addTitle')}
            </span>
          </Button>
        </span>
      </Tooltip>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {loading ? <LoadingState message={t('leaves.loading')} className="py-12" spinnerClassName="h-8 w-8" /> : (
        <LeaveTypesTable rows={activeRows} empty={t('leaves.empty')} onEdit={openEdit} onDelete={handleDelete} isLocked={isLocked} />
      )}

      <LeaveTypeFormModal
        open={modalOpen}
        initial={editing}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        saving={saving}
      />

      <ConfirmDialogEl />
    </div>
  );
}

/* -------------------- Tab 2: Leaves General Settings -------------------- */
function LeavesGeneralPanel() {
  const { t } = useTranslation('settings');
  const [state, setState] = useState(() => loadState('hr.leaves_general', DEFAULT_GENERAL));

  const update = (patch) => {
    const next = { ...state, ...patch };
    setState(next);
    saveState('hr.leaves_general', next);
  };

  return (
    <div className="space-y-5">
      {/* These org-wide leave policies aren't persisted server-side yet (no API
          endpoint), so they can't drive leave accrual for the organization.
          We keep the selections in the browser only and say so honestly. */}
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <span className="font-semibold">{t('hr.comingSoon')}</span> {t('leaves.generalNote')}
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="radio" name="count_from" value="joining" checked={state.count_from === 'joining'}
            onChange={() => update({ count_from: 'joining' })}
            className="h-4 w-4 border-slate-300 text-primary-600 focus:ring-primary-500" />
          {t('leaves.countFromJoining')}
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="radio" name="count_from" value="year_start" checked={state.count_from === 'year_start'}
            onChange={() => update({ count_from: 'year_start' })}
            className="h-4 w-4 border-slate-300 text-primary-600 focus:ring-primary-500" />
          {t('leaves.countFromYearStart')}
        </label>
      </div>

      {state.count_from === 'year_start' ? (
        <div className="max-w-xs">
          <label className="mb-1 block text-sm font-medium text-slate-700">{t('leaves.yearStartsFrom')}</label>
          <Select id="lg-year-start" value={state.year_start_month}
            onChange={(e) => update({ year_start_month: e.target.value })}
            options={MONTHS.map((m) => ({ value: m, label: t(`leaves.month.${m}`) }))} />
        </div>
      ) : null}

      <div className="rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-700">
        <span className="font-semibold">{t('leaves.noteLabel')}</span> {t('leaves.approvalNote')}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
        <span>{t('leaves.managerCan')}</span>
        <div className="w-48">
          <Select id="lg-rm-can" value={state.reporting_manager_can}
            onChange={(e) => update({ reporting_manager_can: e.target.value })}
            options={[
              { value: 'Approve', label: t('leaves.approve') },
              { value: 'Pre-Approve', label: t('leaves.preApprove') },
              { value: 'Not Approve', label: t('leaves.notApprove') },
            ]} />
        </div>
        <span>{t('leaves.theLeave')}</span>
      </div>
    </div>
  );
}

/* -------------------- Tab 3: Archived Leaves Type -------------------- */
function ArchivedLeavesPanel({ leaveTypes, loading, error, reload }) {
  const { t } = useTranslation('settings');
  const archived = useMemo(() => leaveTypes.filter((t) => !t.is_active), [leaveTypes]);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const handleDelete = async (row) => {
    if (!row) return;
    const ok = await confirm({
      title: t('leaves.deleteTitle'),
      message: t('leaves.deleteMessage', { name: row.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await hrService.deleteLeaveType(row.id);
      toast.success(deleted(t('leaves.entity')));
      await reload();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'leave type' }));
    }
  };

  const handleRestore = async (row) => {
    if (!row) return;
    const ok = await confirm({
      title: t('leaves.restoreTitle'),
      message: t('leaves.restoreMessage', { name: row.name }),
      confirmLabel: t('leaves.restore'),
      variant: 'info',
    });
    if (!ok) return;
    try {
      await hrService.updateLeaveType(row.id, { is_active: true });
      toast.success(t('leaves.restored', { name: row.name }));
      await reload();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'restore', entity: 'leave type' }));
    }
  };

  return (
    <>
      {error ? <p className="mb-3 text-sm text-red-600">{error}</p> : null}
      {loading ? <LoadingState message={t('leaves.loadingArchived')} className="py-12" spinnerClassName="h-8 w-8" /> : (
        // Archived rows: Restore (back to active) or Delete — no edit pencil.
        <LeaveTypesTable rows={archived} empty={t('leaves.empty')} onEdit={null} onDelete={handleDelete} onRestore={handleRestore} />
      )}

      <ConfirmDialogEl />
    </>
  );
}

/* -------------------- Container -------------------- */
/**
 * Settings host can drive the active sub-tab via props and hide the in-page tab
 * bar (sub-sections live in the left settings sidebar instead). With no props it
 * still works standalone: internal state + ?sub= URL sync.
 */
export default function LeavesSettings({ activeSubTab: controlledSubTab = null, hideTabBar = false }) {
  const { t } = useTranslation('settings');
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeSubTab, setActiveSubTab] = useState(() => {
    const urlSub = searchParams.get('sub');
    return SUB_TABS.some((t) => t.key === urlSub) ? urlSub : 'types';
  });
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchTypes = useCallback(async () => {
    try {
      setLoading(true); setError(null);
      const res = await hrService.getLeaveTypes();
      setLeaveTypes(res.data?.items || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'leave types' }));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchTypes(); }, [fetchTypes]);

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
    next.set('tab', 'leaves');
    next.set('sub', key);
    setSearchParams(next, { replace: true });
  };

  // Prop wins when provided (parent-controlled); else fall back to local state.
  const effectiveSubTab = controlledSubTab ?? activeSubTab;

  return (
    <Card>
      {!hideTabBar && (
        <div className="mb-5 border-b border-slate-200">
          <div className="flex flex-wrap gap-1">
            {SUB_TABS.map((tab) => {
              const isActive = effectiveSubTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setSubTab(tab.key)}
                  className={`relative px-4 py-2.5 text-sm transition-colors ${
                    isActive ? 'font-semibold text-slate-900' : 'font-medium text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {t(tab.labelKey)}
                  {isActive ? <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary-600" /> : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {effectiveSubTab === 'types' && <LeavesTypePanel leaveTypes={leaveTypes} loading={loading} error={error} reload={fetchTypes} />}
      {effectiveSubTab === 'general' && <LeavesGeneralPanel />}
      {effectiveSubTab === 'archived' && <ArchivedLeavesPanel leaveTypes={leaveTypes} loading={loading} error={error} reload={fetchTypes} />}
    </Card>
  );
}
