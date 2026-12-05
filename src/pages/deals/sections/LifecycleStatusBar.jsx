import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Badge, Card } from '../../../components';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { dealLifecycleService } from '../../../services/dealLifecycleService';
import {
  DEAL_LIFECYCLE_OPTIONS,
  DEAL_LIFECYCLE_LABELS,
  DEAL_LIFECYCLE_BADGE_COLOR,
} from '../../../constants/crmOptions';
import { getErrorMessage } from '../../../utils/apiError';

const stepIndex = (status) => DEAL_LIFECYCLE_OPTIONS.findIndex(s => s.value === status);

const TRANSITION_DESC_KEYS = {
  won: 'crm:sections.descWon',
  in_progress: 'crm:sections.descInProgress',
  completed: 'crm:sections.descCompleted',
  paid: 'crm:sections.descPaid',
  closed: 'crm:sections.descClosed',
};

export default function LifecycleStatusBar({ deal, onRefresh, embedded = false }) {
  const { t } = useTranslation('crm');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirm, ConfirmDialogEl] = useConfirm();

  const currentIdx = stepIndex(deal.lifecycle_status || 'open');

  const handleAdvance = async (targetStatus, label) => {
    setError('');
    const ok = await confirm({
      title: t('crm:sections.confirmTitle', { label }),
      message: t(TRANSITION_DESC_KEYS[targetStatus]),
      confirmLabel: label,
      variant: 'info',
      requireText: false,
    });
    if (!ok) return;
    try {
      setSaving(true);
      setError('');
      await dealLifecycleService.updateStatus(deal.id, targetStatus);
      onRefresh();
    } catch (err) {
      const issues = err?.data?.errors?.issues;
      if (Array.isArray(issues) && issues.length) {
        setError(issues.join('. '));
      } else {
        setError(getErrorMessage(err, { action: 'update', entity: 'the deal status' }));
      }
    } finally {
      setSaving(false);
    }
  };

  // Determine next action
  const getNextAction = () => {
    switch (deal.lifecycle_status) {
      case 'open': return deal.stage === 'won' ? { status: 'won', label: t('crm:sections.markAsWon') } : null;
      case 'won': return { status: 'in_progress', label: t('crm:sections.startExecution') };
      case 'in_progress': return { status: 'completed', label: t('crm:sections.markCompleted') };
      case 'completed': return { status: 'paid', label: t('crm:sections.markPaid') };
      case 'paid': return { status: 'closed', label: t('crm:sections.closeDeal') };
      default: return null;
    }
  };

  const nextAction = getNextAction();

  // Shared inner content — the header (title + status badge + the single next-step
  // action) sits on one row above a slim progress track, so the whole thing reads
  // as a compact strip whether it's a standalone card or embedded in a tab.
  const body = (
    <>
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-sm font-semibold text-slate-800">{t('crm:sections.dealLifecycle')}</h3>
          <Badge color={DEAL_LIFECYCLE_BADGE_COLOR[deal.lifecycle_status] || 'gray'}>
            {DEAL_LIFECYCLE_LABELS[deal.lifecycle_status] || deal.lifecycle_status || t('crm:sections.lifecycleOpen')}
          </Badge>
        </div>
        {nextAction && (
          <Button size="sm" onClick={() => handleAdvance(nextAction.status, nextAction.label)} disabled={saving}>
            {saving ? t('crm:shared.updating') : nextAction.label}
          </Button>
        )}
        {!nextAction && deal.lifecycle_status === 'open' && deal.stage !== 'won' && (
          <span className="text-xs text-slate-400">{t('crm:sections.moveStageToWon')}</span>
        )}
      </div>

      {/* Progress Steps */}
      <div className="flex items-center gap-1">
        {DEAL_LIFECYCLE_OPTIONS.map((step, idx) => {
          const isCompleted = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          return (
            <div key={step.value} className="min-w-0 flex-1">
              <div className={`h-2 rounded-full ${isCompleted ? 'bg-primary-500' : 'bg-slate-200'} ${isCurrent ? 'ring-2 ring-primary-300' : ''}`} />
              <p className={`truncate text-[10px] mt-1 text-center sm:text-xs ${isCurrent ? 'font-semibold text-primary-700' : 'text-slate-400'}`} title={step.label}>{step.label}</p>
            </div>
          );
        })}
      </div>

      {error && <p className="text-red-600 text-sm mt-3">{error}</p>}
    </>
  );

  return (
    <>
      {embedded ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3.5">{body}</div>
      ) : (
        <Card>{body}</Card>
      )}

      <ConfirmDialogEl />
    </>
  );
}
