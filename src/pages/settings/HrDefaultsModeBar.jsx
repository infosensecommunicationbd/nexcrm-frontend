import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import hrService from '../../services/hrService';
import { Badge, Button } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../utils/apiError';

/**
 * Banner + toggle for an HR default list (departments / designations / leave
 * types). In Managed mode the system rows are governed by the platform admin's
 * defaults (locked + live-synced); the org can still add its own custom rows.
 * "Customize" hands the org full ownership; "Reset to default" re-adopts the
 * platform set and resumes syncing.
 *
 * Props:
 *  - type: 'departments' | 'designations' | 'leave-types' (URL token)
 *  - useDefaults: boolean (Managed when true)
 *  - systemCount, customCount: numbers for the summary line
 *  - noun: plural label, e.g. "departments"
 *  - onChanged: called after a successful toggle (refetch list + mode)
 */
export default function HrDefaultsModeBar({ type, useDefaults, systemCount = 0, customCount = 0, noun = 'items', onChanged }) {
  const { t } = useTranslation('settings');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();

  const run = async () => {
    const customizing = useDefaults;
    const ok = await confirm({
      title: customizing ? t('defaults.customizeList') : t('defaults.resetToDefault'),
      message: customizing ? t('defaults.takeOwnership') : t('defaults.readopt'),
      confirmLabel: customizing ? t('defaults.customize') : t('common:actions.reset'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;

    setBusy(true);
    try {
      const res = customizing
        ? await hrService.customizeDefaults(type)
        : await hrService.resetDefaults(type);
      // Prefer the server message — on reset it reports the reconcile outcome
      // (added / adopted / renamed counts), which a generic label would hide.
      toast.success(res?.message || (customizing ? t('defaults.listCustomized') : t('defaults.resetToDefault')));
      onChanged?.();
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'update', entity: noun }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`mb-4 rounded-lg border p-3 ${useDefaults ? 'border-primary-200 bg-primary-50' : 'border-slate-200 bg-slate-50'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${useDefaults ? 'bg-primary-100 text-primary-600' : 'bg-slate-200 text-slate-500'}`}>
            {useDefaults ? (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" /></svg>
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125" /></svg>
            )}
          </span>
          <div className="text-sm">
            <p className="font-medium text-slate-800">
              {useDefaults ? t('defaults.usingStandard') : t('defaults.customList')}
            </p>
            <p className="text-slate-500">
              {useDefaults
                ? t('defaults.managedDescription', { noun })
                : t('defaults.customDescription', { noun })}
              {(systemCount > 0 || customCount > 0) && (
                <span className="text-slate-400"> · {t('defaults.counts', { systemCount, customCount })}</span>
              )}
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={run}
          disabled={busy}
          className="shrink-0"
        >
          {busy ? t('defaults.working') : useDefaults ? t('defaults.customize') : t('defaults.resetToDefault')}
        </Button>
      </div>
      <ConfirmDialogEl />
    </div>
  );
}

/** Small pill marking a row that's governed by the platform defaults. */
export function DefaultBadge() {
  const { t } = useTranslation('settings');
  return (
    <span className="ms-2 inline-flex">
      <Badge color="blue">
        <svg className="me-1 h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" /></svg>
      {t('defaults.defaultBadge')}
      </Badge>
    </span>
  );
}
