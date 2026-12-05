import { useEffect, useState } from 'react';
import { Button, Input, Select, Checkbox } from '../../components';
import Modal from '../ui/Modal';
import timeLogService from '../../services/timeLogService';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../utils/apiError';

/**
 * Start a project timer. Shared by the My Time hub and the global work-clock pill
 * in the header. Starting an open timer also auto-clocks-in attendance on the
 * backend, so callers should refresh both the active-timer and attendance state.
 */
export default function StartTimerModal({ isOpen, onClose, projectOptions, onStarted, onError }) {
  const { t } = useTranslation('portal');
  const [projectId, setProjectId] = useState('');
  const [description, setDescription] = useState('');
  const [billable, setBillable] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) { setProjectId(''); setDescription(''); setBillable(false); setSubmitting(false); }
  }, [isOpen]);

  const start = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await timeLogService.start({
        project_id: projectId ? Number(projectId) : null,
        description: description.trim() || null,
        billable,
        started_at: new Date().toISOString(),
      });
      onStarted?.(res?.data ?? null);
    } catch (err) {
      onError?.(getErrorMessage(err, { action: 'create', entity: 'timer' }));
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('timer.title')}
      size="md"
      placement="right"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
          <Button variant="success" onClick={start} disabled={submitting}>{submitting ? t('timer.starting') : t('timer.start')}</Button>
        </>
      )}
    >
      <div className="space-y-4">
        <Select label={t('timer.projectOptional')} id="mt-start-project" options={projectOptions} value={projectId} onChange={(e) => setProjectId(e.target.value)} />
        <Input label={t('timer.descriptionOptional')} id="mt-start-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('timer.descriptionPlaceholder')} />
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <Checkbox checked={billable} onChange={(e) => setBillable(e.target.checked)} aria-label={t('timer.billable')} />
          {t('timer.billable')}
        </label>
      </div>
    </Modal>
  );
}
