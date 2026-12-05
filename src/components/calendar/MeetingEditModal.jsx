import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Select from '../ui/Select';
import meetingService from '../../services/meetingService';
import DynamicFormFields from '../custom-fields/DynamicFormFields';
import { useTranslation } from 'react-i18next';
import useSystemFieldConfig from '../custom-fields/useSystemFieldConfig';

/* ── Helpers ──────────────────────────────────────────────────── */

const trimTime = (t) => (t ? String(t).slice(0, 5) : ''); // 'HH:MM:SS' → 'HH:MM'

function fromMeeting(m) {
  return {
    title: m?.title || '',
    description: m?.description || '',
    date: m?.meeting_date ? String(m.meeting_date).slice(0, 10) : '',
    start: trimTime(m?.start_time),
    end: trimTime(m?.end_time),
    status: m?.status || 'scheduled',
    mode: m?.meeting_url ? 'link' : 'none',
    location: m?.location || '',
    meetingUrl: m?.meeting_url || '',
    custom_fields: m?.custom_fields || {},
  };
}



/* ── Main component ───────────────────────────────────────────── */
export default function MeetingEditModal({ open, meeting, onClose, onSaved }) {
  const { t } = useTranslation('calendar');
  const MODE_OPTIONS = [
    { value: 'link', label: t('meetings.linkModeEdit') },
    { value: 'none', label: t('meetings.inPerson') },
  ];
  const STATUS_OPTIONS = [
    { value: 'scheduled', label: t('meetings.statusScheduled') },
    { value: 'completed', label: t('meetings.statusCompleted') },
    { value: 'cancelled', label: t('meetings.statusCancelled') },
  ];
  const sys = useSystemFieldConfig('meeting', ['title', 'meeting_date']);
  const [form, setForm] = useState(() => fromMeeting(meeting));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Re-seed the form whenever the modal opens for a (possibly new) meeting.
  useEffect(() => {
    if (open) setForm(fromMeeting(meeting));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, meeting?.id]);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async () => {
    // Map this form's state onto the built-in (system) field keys so admin
    // Required toggles in Settings → Custom Fields are enforced here too.
    // Mode-specific keys are only included when their input is actually rendered.
    const sysValues = {
      title: form.title,
      meeting_date: form.date,
      description: form.description,
      start_time: form.start,
      end_time: form.end,
      status: form.status,
    };
    if (form.mode === 'none') sysValues.location = form.location;
    else sysValues.meeting_url = form.meetingUrl;
    const sysErrors = sys.missingRequired(sysValues);
    const firstSysError = Object.values(sysErrors)[0];
    if (firstSysError) { setError(firstSysError); return; }

    if (!form.title.trim()) { setError(t('meetings.titleRequired')); return; }
    if (!form.date) { setError(t('meetings.dateRequired')); return; }
    if (form.start && form.end && form.end < form.start) {
      setError(t('meetings.endAfterStart')); return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description,
      meeting_date: form.date,
      start_time: form.start || null,
      end_time: form.end || null,
      status: form.status,
      location: form.mode === 'none' ? (form.location || null) : null,
      meeting_url: form.mode === 'link' ? (form.meetingUrl.trim() || null) : null,
      custom_fields: form.custom_fields || {},
    };

    setSaving(true);
    setError('');
    try {
      const res = await meetingService.update(meeting.id, payload);
      onSaved?.(res.data?.data ?? res.data);
      onClose?.();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || t('meetings.failedUpdate'));
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';
  const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={t('meetings.editMeeting')}
      size="lg"
      placement="right"
      footer={
        <>
          <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-700">
            {t('common:actions.cancel')}
          </button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? t('common:actions.saving') : t('meetings.saveChanges')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Error shown at the top so a blocked submit is visible without scrolling. */}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <div>
          <label className={labelClass}>{t('meetings.title')}<span className="ml-0.5 text-red-500">*</span></label>
          <input className={inputClass} placeholder={t('meetings.meetingTitlePlaceholder')} value={form.title} onChange={update('title')} />
        </div>

        {sys.isVisible('description') && (
          <div>
            <label className={labelClass}>{t('meetings.description')}{sys.isRequired('description') && <span className="ml-0.5 text-red-500">*</span>}</label>
            <textarea rows={3} className={inputClass} placeholder={t('meetings.agendaPlaceholder')} value={form.description} onChange={update('description')} required={sys.isRequired('description')} />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className={labelClass}>{t('meetings.date')}<span className="ml-0.5 text-red-500">*</span></label>
            <input type="date" className={inputClass} value={form.date} onChange={update('date')} />
          </div>
          {sys.isVisible('start_time') && (
            <div>
              <label className={labelClass}>{t('meetings.start')}{sys.isRequired('start_time') && <span className="ml-0.5 text-red-500">*</span>}</label>
              <input type="time" className={inputClass} value={form.start} onChange={update('start')} required={sys.isRequired('start_time')} />
            </div>
          )}
          {sys.isVisible('end_time') && (
            <div>
              <label className={labelClass}>{t('meetings.end')}{sys.isRequired('end_time') && <span className="ml-0.5 text-red-500">*</span>}</label>
              <input type="time" className={inputClass} value={form.end} onChange={update('end')} required={sys.isRequired('end_time')} />
            </div>
          )}
        </div>

        {sys.isVisible('status') && (
          <div>
            <label className={labelClass}>{t('meetings.status')}{sys.isRequired('status') && <span className="ml-0.5 text-red-500">*</span>}</label>
            <Select value={form.status} onChange={update('status')} options={STATUS_OPTIONS} required={sys.isRequired('status')} />
          </div>
        )}

        <div>
          <label className={labelClass}>{t('meetings.conferencing')}</label>
          <div className="grid grid-cols-2 gap-2">
            {MODE_OPTIONS.map((opt) => {
              const active = form.mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setForm((f) => ({ ...f, mode: opt.value }))}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {form.mode === 'none' ? (
          sys.isVisible('location') && (
            <div>
              <label className={labelClass}>{t('meetings.location')}{sys.isRequired('location') && <span className="ml-0.5 text-red-500">*</span>}</label>
              <input className={inputClass} placeholder={t('meetings.locationPlaceholder')} value={form.location} onChange={update('location')} required={sys.isRequired('location')} />
            </div>
          )
        ) : (
          sys.isVisible('meeting_url') && (
            <div>
              <label className={labelClass}>{t('meetings.meetingUrl')}{sys.isRequired('meeting_url') && <span className="ml-0.5 text-red-500">*</span>}</label>
              <input type="url" className={inputClass} placeholder="https://…" value={form.meetingUrl} onChange={update('meetingUrl')} required={sys.isRequired('meeting_url')} />
              <p className="mt-1 text-[11px] text-slate-400">{t('meetings.linkPasteHintEdit')}</p>
            </div>
          )
        )}

        {/* Custom fields */}
        <div className="mt-6">
          <DynamicFormFields entityType="meeting" values={form} onChange={setForm} errors={{}} customOnly />
        </div>
      </div>
    </Modal>
  );
}
