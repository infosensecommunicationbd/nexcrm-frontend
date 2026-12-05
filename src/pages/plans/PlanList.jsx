import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  Table,
  Textarea,
} from '../../components';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../components/custom-fields/useSystemFieldConfig';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import planService from '../../services/planService';
import { useTranslation } from 'react-i18next';

/* ─── FeatureTagInput ──────────────────────────────────────────────────────── */
function FeatureTagInput({ value = [], onChange }) {
  const { t } = useTranslation('billing');
  const [input, setInput] = useState('');

  const add = () => {
    const trimmed = input.trim();
    if (trimmed && !value.includes(trimmed)) {
      onChange([...value, trimmed]);
    }
    setInput('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      add();
    }
  };

  const remove = (idx) => onChange(value.filter((_, i) => i !== idx));

  return (
    <div>
      <div className="flex items-start gap-2 mb-2">
        <Input
          id="plan-feature-input"
          className="flex-1"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('plans.featurePlaceholder')}
        />
        <Button type="button" variant="secondary" onClick={add}>
          {t('plans.add')}
        </Button>
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((feat, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700"
            >
              {feat}
              <button
                type="button"
                onClick={() => remove(idx)}
                className="ms-0.5 text-slate-400 hover:text-slate-600 leading-none"
                aria-label={t('plans.removeFeature', { feature: feat })}
              >
                &times;
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── Constants ───────────────────────────────────────────────────────────── */

const EMPTY_FORM = {
  name: '',
  price: '',
  description: '',
  billing_interval: 'monthly',
  is_active: true,
  trial_days: 0,
  features: [],
  entitlements: { modules: [], max_users: '' },
  is_featured: false,
  sort_order: 0,
  custom_fields: {},
};

/* ─── PlanList ────────────────────────────────────────────────────────────── */
export default function PlanList() {
  const { t } = useTranslation('billing');
  const BILLING_INTERVAL_OPTIONS = [
    { value: 'monthly', label: t('interval.monthly') },
    { value: 'quarterly', label: t('interval.quarterly') },
    { value: 'yearly', label: t('interval.yearly') },
    { value: 'one_time', label: t('interval.one_time') },
  ];
  const navigate = useNavigate();
  const sys = useSystemFieldConfig('plan', ['name']);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [plans, setPlans] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [intervalFilter, setIntervalFilter] = useState('');
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  // Plan entitlements editor: the module catalog (GET /plans/modules) + helpers.
  const [moduleCatalog, setModuleCatalog] = useState([]);
  const ensureCatalog = async () => {
    if (moduleCatalog.length) return moduleCatalog;
    try {
      const res = await planService.getModules();
      const list = res?.data?.modules || [];
      setModuleCatalog(list);
      return list;
    } catch {
      return [];
    }
  };
  const setEntitlements = (patch) =>
    setForm((f) => ({ ...f, entitlements: { ...(f.entitlements || { modules: [], max_users: '' }), ...patch } }));
  const toggleModule = (key, on) =>
    setForm((f) => {
      const current = new Set(f.entitlements?.modules || []);
      if (on) current.add(key);
      else current.delete(key);
      return { ...f, entitlements: { ...(f.entitlements || {}), modules: moduleCatalog.map((m) => m.key).filter((k) => current.has(k)) } };
    });
  const [saving, setSaving] = useState(false);

  const fetchPlans = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await planService.getAll({
        per_page: 25,
        page,
        ...(search ? { search } : {}),
        ...(statusFilter !== '' ? { is_active: statusFilter } : {}),
        ...(intervalFilter ? { billing_interval: intervalFilter } : {}),
      });
      setPlans(res.data?.items || []);
      setPagination(res.data?.pagination || null);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'plans' }));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, intervalFilter, page]);

  useEffect(() => {
    const t = setTimeout(fetchPlans, 300);
    return () => clearTimeout(t);
  }, [fetchPlans]);

  const hasFilters = !!(search || statusFilter !== '' || intervalFilter);

  const openAdd = () => {
    setSelectedPlan(null);
    setForm(EMPTY_FORM);
    // A new plan starts with every module included; untick to restrict.
    ensureCatalog().then((list) => setEntitlements({ modules: list.map((m) => m.key), max_users: '' }));
    setFormErrors({});
    setShowModal(true);
  };

  const openEdit = (plan) => {
    ensureCatalog();
    setSelectedPlan(plan);
    setForm({
      name: plan.name || '',
      price: plan.price ?? '',
      description: plan.description || '',
      billing_interval: plan.billing_interval || 'monthly',
      is_active: !!plan.is_active,
      trial_days: plan.trial_days ?? 0,
      features: Array.isArray(plan.features) ? plan.features : [],
      entitlements: {
        modules: Array.isArray(plan.entitlements?.modules) ? plan.entitlements.modules : [],
        max_users: plan.entitlements?.max_users ?? '',
      },
      is_featured: !!plan.is_featured,
      sort_order: plan.sort_order ?? 0,
      custom_fields: plan.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const errors = { ...sys.missingRequired(form) };
    if (!form.name.trim()) errors.name = t('plans.planNameRequired');
    if (sys.isRequired('price') && String(form.price).trim() === '') errors.price = t('plans.priceRequired');
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...form,
        price: form.price === '' ? null : Number(form.price),
        trial_days: Number(form.trial_days) || 0,
        sort_order: Number(form.sort_order) || 0,
        features: Array.isArray(form.features) ? form.features.filter(Boolean) : [],
        entitlements: {
          modules: form.entitlements?.modules || [],
          max_users:
            form.entitlements?.max_users === '' || form.entitlements?.max_users == null
              ? null
              : Number(form.entitlements.max_users),
        },
      };
      if (selectedPlan) {
        await planService.update(selectedPlan.id, payload);
      } else {
        await planService.create(payload);
      }
      setShowModal(false);
      await fetchPlans();
    } catch (err) {
      // Surface per-field 422 errors inline (name/price/custom fields) while
      // keeping a general fallback for fields without an inline slot.
      setFormErrors({
        ...(err.fieldErrors || {}),
        general: err.message || t('plans.failedToSave'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (plan) => {
    const ok = await confirm({
      title: t('plans.deletePlan'),
      message: t('plans.deleteMessage', { name: plan.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await planService.delete(plan.id);
      toast.success(t('plans.planDeleted', { name: plan.name }));
      await fetchPlans();
    } catch (err) {
      // Toast — setting `error` would blank the whole list behind ErrorState.
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'plan' }));
    }
  };

  const columns = [
    {
      key: 'name',
      label: t('plans.name'),
      render: (_, row) => (
        <button
          type="button"
          onClick={() => navigate(`/super-admin/plans/${row.id}`)}
          className="text-sm font-medium text-primary-600 hover:underline"
        >
          {row.name}
        </button>
      ),
    },
    {
      key: 'price',
      label: t('plans.price'),
      render: (value) => (value != null ? formatCurrency(value) : '—'),
    },
    {
      key: 'billing_interval',
      label: t('plans.billing'),
      render: (value) => (
        <Badge color="blue">
          {BILLING_INTERVAL_OPTIONS.find((opt) => opt.value === value)?.label || value}
        </Badge>
      ),
    },
    {
      key: 'trial_days',
      label: t('plans.trial'),
      render: (value) =>
        value > 0 ? (
          <Badge color="blue">{t('plans.trialBadge', { days: value })}</Badge>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: 'is_featured',
      label: t('plans.popular'),
      render: (value) =>
        value ? <Badge color="purple">{t('plans.popular')}</Badge> : null,
    },
    {
      key: 'is_active',
      label: t('plans.status'),
      render: (value) => (
        <Badge color={value ? 'green' : 'gray'}>{value ? t('status.active') : t('status.inactive')}</Badge>
      ),
    },
    {
      key: 'created_at',
      label: t('plans.created'),
      render: (value) => formatDate(value),
    },
    {
      key: 'actions',
      label: '',
      render: (_, row) => (
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => openEdit(row)}>
            {t('common:actions.edit')}
          </Button>
          <Button size="sm" variant="danger" onClick={() => handleDelete(row)}>
            {t('common:actions.delete')}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <ConfirmDialogEl />
      <PageHeader
        title={t('plans.title')}
        description={t('plans.description')}
        actions={
          <Button onClick={openAdd}>{t('plans.newPlan')}</Button>
        }
      />

      {/* Toolbar — server-driven search + filters (PlanController::index). */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input
          type="search"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder={t('plans.searchPlaceholder')}
          aria-label={t('plans.searchLabel')}
          className="w-56"
        />
        <Select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          options={[
            { value: '', label: t('status.allStatuses') },
            { value: '1', label: t('status.active') },
            { value: '0', label: t('status.inactive') },
          ]}
          aria-label={t('plans.statusFilter')}
          className="w-40"
        />
        <Select
          value={intervalFilter}
          onChange={(e) => { setIntervalFilter(e.target.value); setPage(1); }}
          options={[{ value: '', label: t('status.allIntervals') }, ...BILLING_INTERVAL_OPTIONS]}
          aria-label={t('plans.intervalFilter')}
          className="w-48"
        />
      </div>

      {loading && plans.length === 0 ? (
        <LoadingState message={t('plans.loadingPlans')} />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchPlans} />
      ) : plans.length === 0 ? (
        <Card>
          <EmptyState
            title={hasFilters ? t('plans.noMatchTitle') : t('plans.emptyTitle')}
            description={hasFilters ? t('plans.noMatchDesc') : t('plans.emptyDesc')}
          />
          {!hasFilters && (
            <div className="mt-4 flex justify-center">
              <Button onClick={openAdd}>{t('plans.newPlan')}</Button>
            </div>
          )}
        </Card>
      ) : (
        <Card className="!p-0">
          <Table columns={columns} data={plans} />
          {pagination && pagination.last_page > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-sm text-slate-600">
              <span>
                {t('plans.pageOf', { current: pagination.current_page, last: pagination.last_page, total: pagination.total })}
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  {t('common:actions.previous')}
                </Button>
                <Button size="sm" variant="secondary" disabled={page >= pagination.last_page} onClick={() => setPage((p) => p + 1)}>
                  {t('common:actions.next')}
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={selectedPlan ? t('plans.editPlan') : t('plans.newPlanTitle')}
        placement="right"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>
              {t('common:actions.cancel')}
            </Button>
            <Button onClick={handleSubmit} disabled={saving}>
              {saving ? t('common:actions.saving') : t('plans.savePlan')}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formErrors.general && (
            <p className="text-sm text-red-600">{formErrors.general}</p>
          )}

          <Input
            id="plan-name"
            label={t('plans.planName')}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={formErrors.name}
            required
          />

          {sys.isVisible('price') && (
            <Input
              id="plan-price"
              label={t('plans.price')}
              type="number"
              step="0.01"
              min="0"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              error={formErrors.price}
              required={sys.isRequired('price')}
            />
          )}

          {sys.isVisible('billing_interval') && (
            <Select
              id="plan-interval"
              label={t('plans.billingInterval')}
              options={BILLING_INTERVAL_OPTIONS}
              value={form.billing_interval}
              onChange={(e) => setForm({ ...form, billing_interval: e.target.value })}
              required={sys.isRequired('billing_interval')}
            />
          )}

          {sys.isVisible('description') && (
            <Textarea
              id="plan-description"
              label={t('planDetails.description')}
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              error={formErrors.description}
              required={sys.isRequired('description')}
            />
          )}

          {/* Active toggle */}
          {sys.isVisible('is_active') && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                checked={!!form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                aria-label={t('plans.activeLabel')}
              />
              {t('plans.activeLabel')}
            </label>
          )}

          <hr className="border-slate-100" />

          {/* Trial duration */}
          {sys.isVisible('trial_days') && (
            <div>
              <Input
                id="plan-trial-days"
                label={t('plans.trialDuration')}
                type="number"
                min="0"
                max="365"
                step="1"
                value={form.trial_days}
                onChange={(e) =>
                  setForm({ ...form, trial_days: Math.max(0, parseInt(e.target.value, 10) || 0) })
                }
                required={sys.isRequired('trial_days')}
              />
              <p className="mt-1 text-xs text-slate-400">
                {t('plans.trialHint')}
              </p>
            </div>
          )}

          {/* Features */}
          <div>
            <label className="block text-sm font-medium text-slate-900 mb-1">
              {t('plans.features')}
            </label>
            <FeatureTagInput
              value={form.features}
              onChange={(features) => setForm({ ...form, features })}
            />
            <p className="mt-1 text-xs text-slate-400">
              {t('plans.featuresHint')}
            </p>
          </div>

          {/* Included modules + user cap (plan entitlements) */}
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-sm font-medium text-slate-900">{t('plans.includedModules')}</span>
              <span className="flex gap-3 text-xs">
                <button type="button" className="text-primary-600 hover:underline" onClick={() => setEntitlements({ modules: moduleCatalog.map((m) => m.key) })}>
                  {t('plans.selectAll')}
                </button>
                <button type="button" className="text-slate-500 hover:underline" onClick={() => setEntitlements({ modules: [] })}>
                  {t('plans.clear')}
                </button>
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {t('plans.modulesHint')}
            </p>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {moduleCatalog.map((m) => (
                <label key={m.key} className="flex items-start gap-2 text-sm text-slate-700" title={m.description}>
                  <Checkbox
                    checked={(form.entitlements?.modules || []).includes(m.key)}
                    onChange={(e) => toggleModule(m.key, e.target.checked)}
                    aria-label={m.label}
                  />
                  <span>{m.label}</span>
                </label>
              ))}
              {!moduleCatalog.length && <span className="text-xs text-slate-400">{t('plans.loadingModules')}</span>}
            </div>
            {moduleCatalog.length > 0 && !(form.entitlements?.modules || []).length && (
              <p className="mt-2 text-xs text-amber-700">{t('plans.noModulesWarning')}</p>
            )}
            <div className="mt-3 max-w-xs">
              <Input
                id="plan-max-users"
                label={t('plans.maxUsers')}
                type="number"
                min="1"
                step="1"
                placeholder={t('plans.unlimited')}
                value={form.entitlements?.max_users ?? ''}
                onChange={(e) => setEntitlements({ max_users: e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value, 10) || 1) })}
              />
              <p className="mt-1 text-xs text-slate-400">{t('plans.maxUsersHint')}</p>
            </div>
          </div>

          {/* Sort order */}
          {sys.isVisible('sort_order') && (
            <div>
              <Input
                id="plan-sort-order"
                label={t('plans.sortOrder')}
                type="number"
                min="0"
                max="9999"
                step="1"
                value={form.sort_order}
                onChange={(e) =>
                  setForm({ ...form, sort_order: Math.max(0, parseInt(e.target.value, 10) || 0) })
                }
                required={sys.isRequired('sort_order')}
              />
              <p className="mt-1 text-xs text-slate-400">
                {t('plans.sortOrderHint')}
              </p>
            </div>
          )}

          {/* Mark as popular */}
          {sys.isVisible('is_featured') && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                checked={!!form.is_featured}
                onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                aria-label={t('plans.markAsPopular')}
              />
              {t('plans.markPopular')}
            </label>
          )}

          <div className="mt-4">
            <DynamicFormFields
              entityType="plan"
              values={form}
              onChange={setForm}
              errors={formErrors}
              customOnly
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
