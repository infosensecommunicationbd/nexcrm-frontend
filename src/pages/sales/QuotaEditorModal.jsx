import { useEffect, useMemo, useState } from 'react';
import { Modal, Button, Input, LoadingState } from '../../components';
import { useToast } from '../../components/ui/Toast';
import employeeService from '../../services/employeeService';
import salesQuotaService from '../../services/salesQuotaService';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';

// Format a 'YYYY-MM' period as a human month label (e.g. "July 2026").
function periodLabel(period, language) {
  if (!period || !/^\d{4}-\d{2}$/.test(period)) return period || '';
  const [y, m] = period.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(language || undefined, { month: 'long', year: 'numeric' });
}

/**
 * Org-admin editor for per-rep monthly sales quotas. Lists CRM-assignable reps
 * with an editable target for the given `period` ('YYYY-MM'); saving upserts each
 * changed row via salesQuotaService and reports back so the leaderboard refreshes.
 */
export default function QuotaEditorModal({ isOpen, onClose, period, onSaved }) {
  const { t, i18n } = useTranslation('sales');
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reps, setReps] = useState([]);
  // Map of user_id -> target string (what's shown in the inputs).
  const [targets, setTargets] = useState({});
  // The originally-loaded values, to detect which rows actually changed.
  const [original, setOriginal] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const [repRes, quotaRes] = await Promise.all([
          employeeService.getCrmAssignable({ per_page: 100, sort_by: 'name', sort_order: 'asc' }),
          salesQuotaService.getAll({ period }),
        ]);
        if (cancelled) return;
        // /crm-employees returns { items, pagination, ... } under the envelope `data`,
        // so the rep array lives at data.items (mirrors every other caller, e.g. DealList).
        const repList = repRes.data?.items || repRes.data || [];
        const quotaList = quotaRes.data || [];
        const byUser = {};
        quotaList.forEach((q) => { byUser[q.user_id] = q.target_amount > 0 ? String(q.target_amount) : ''; });
        const seeded = {};
        repList.forEach((r) => { seeded[r.id] = byUser[r.id] ?? ''; });
        setReps(repList);
        setTargets(seeded);
        setOriginal(seeded);
      } catch (err) {
        if (!cancelled) toast.error(getErrorMessage(err, { action: 'load', entity: 'quotas' }));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, period]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirtyIds = useMemo(
    () => reps.filter((r) => (targets[r.id] || '') !== (original[r.id] || '')).map((r) => r.id),
    [reps, targets, original],
  );

  const handleSave = async () => {
    if (dirtyIds.length === 0) { onClose(); return; }
    setSaving(true);
    try {
      const results = await Promise.allSettled(
        dirtyIds.map((id) => salesQuotaService.save({
          user_id: id,
          period,
          target_amount: Number(targets[id]) || 0,
        })),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      if (failed > 0) {
        toast.error(t('quotas.partialSave', { saved: dirtyIds.length - failed, failed }));
      } else {
        toast.success(t('quotas.saved'));
      }
      setOriginal(targets);
      onSaved?.();
      if (failed === 0) onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'quotas' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('quotas.title')}
      size="md"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>{t('common:actions.cancel')}</Button>
          <Button onClick={handleSave} loading={saving} disabled={loading}>{t('quotas.saveQuotas')}</Button>
        </>
      )}
    >
      <p className="mb-4 text-xs text-slate-500">
        {t('quotas.monthlyTargetsFor')} <span className="font-medium text-slate-700">{periodLabel(period, i18n.language)}</span>
      </p>
      {loading ? (
        <LoadingState />
      ) : reps.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{t('quotas.noTeamMembers')}</p>
      ) : (
        <div className="space-y-2">
          {reps.map((r) => (
            <div key={r.id} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{r.name}</span>
              <div className="relative w-40">
                <span className="pointer-events-none absolute start-3 top-1/2 z-10 -translate-y-1/2 text-sm text-slate-400">$</span>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  className="[&_input]:ps-7"
                  value={targets[r.id] ?? ''}
                  onChange={(e) => setTargets((prev) => ({ ...prev, [r.id]: e.target.value }))}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
