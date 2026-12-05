import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Select from '../ui/Select';
import Textarea from '../ui/Textarea';
import { useToast } from '../ui/Toast';
import callLogService from '../../services/callLogService';
import { created } from '../../constants/messages';
import { getErrorMessage } from '../../utils/apiError';
import { todayInput } from '../../utils/formatters';

/* Direction + outcome values mirror the backend allow-list
   (CallLog::DIRECTIONS / CallLog::OUTCOMES) exactly so a save never 422s. */
const DIRECTION_OPTIONS = [
  { value: 'outbound', labelKey: 'logCall.outbound' },
  { value: 'inbound', labelKey: 'logCall.inbound' },
];

const OUTCOME_OPTIONS = [
  { value: '', labelKey: 'logCall.selectOutcome' },
  { value: 'connected', labelKey: 'logCall.connected' },
  { value: 'voicemail', labelKey: 'logCall.voicemail' },
  { value: 'no_answer', labelKey: 'logCall.noAnswer' },
  { value: 'busy', labelKey: 'logCall.busy' },
  { value: 'wrong_number', labelKey: 'logCall.wrongNumber' },
  { value: 'follow_up', labelKey: 'logCall.followUp' },
];

const emptyForm = () => ({
  direction: 'outbound',
  outcome: '',
  duration: '',
  notes: '',
  called_at: todayInput(),
});

/**
 * Reusable "Log Call" modal — records a call with a disposition against a
 * contact, deal, or company. Pass exactly one of contactId / dealId / companyId.
 * Persists to the real /call-logs endpoint and toasts on success.
 */
export default function LogCallModal({ isOpen, onClose, contactId, dealId, companyId, onLogged }) {
  const { t } = useTranslation('records');
  const withLabels = (opts) => opts.map((o) => (o.labelKey ? { ...o, label: t(o.labelKey) } : o));
  const toast = useToast();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    if (isOpen) setForm(emptyForm());
  }, [isOpen]);

  const handleSubmit = async () => {
    setSaving(true);
    try {
      const payload = {
        direction: form.direction,
        outcome: form.outcome || undefined,
        // Minutes in the UI → seconds in the API.
        duration_seconds: form.duration !== '' ? Math.max(0, Math.round(Number(form.duration) * 60)) : undefined,
        notes: form.notes.trim() || undefined,
        called_at: form.called_at || undefined,
      };
      if (contactId) payload.contact_id = Number(contactId);
      if (dealId) payload.deal_id = Number(dealId);
      if (companyId) payload.company_id = Number(companyId);

      const res = await callLogService.create(payload);
      const log = res.data?.data ?? res.data;
      toast.success(created('Call'));
      onLogged?.(log || payload);
      onClose?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('logCall.couldNotLog') }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('logCall.title')}
      placement="right"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>{t('common:actions.cancel')}</Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? t('common:actions.saving') : t('logCall.saveLog')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label={t('logCall.direction')}
            options={withLabels(DIRECTION_OPTIONS)}
            value={form.direction}
            onChange={update('direction')}
          />
          <Select
            label={t('logCall.outcome')}
            options={withLabels(OUTCOME_OPTIONS)}
            value={form.outcome}
            onChange={update('outcome')}
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label={t('logCall.durationMin')}
            type="number"
            min="0"
            value={form.duration}
            onChange={update('duration')}
          />
          <Input
            label={t('logCall.calledAt')}
            type="date"
            value={form.called_at}
            onChange={update('called_at')}
          />
        </div>
        <Textarea
          label={t('logCall.notes')}
          rows={4}
          value={form.notes}
          onChange={update('notes')}
        />
      </div>
    </Modal>
  );
}
