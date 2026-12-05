import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Select from '../ui/Select';
import Toggle from '../ui/Toggle';
import { Spinner } from '../ui/LoadingState';
import { useToast } from '../ui/Toast';
import meetingService from '../../services/meetingService';
import myCalendarService from '../../services/myCalendarService';
import contactService from '../../services/contactService';
import companyService from '../../services/companyService';
import dealService from '../../services/dealService';
import employeeService from '../../services/employeeService';
import useAuth from '../../hooks/useAuth';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';
import DynamicFormFields from '../custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../custom-fields/useSystemFieldConfig';

/* ── Helpers ──────────────────────────────────────────────────── */

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Next round half-hour (HH:MM, 24h), falling back to 09:00. */
function nextHalfHour() {
  try {
    const d = new Date();
    let h = d.getHours();
    let m = d.getMinutes();
    if (m < 30) m = 30;
    else { m = 0; h += 1; }
    if (h > 23) return '09:00';
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  } catch {
    return '09:00';
  }
}

/** Add `mins` minutes to an HH:MM string, clamped to same day. */
function addMinutes(hhmm, mins) {
  const [h, m] = (hhmm || '09:00').split(':').map(Number);
  let total = h * 60 + m + mins;
  if (total >= 24 * 60) total = 24 * 60 - 1;
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

function parseGuests(raw) {
  return (raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildEmptyForm({ defaultTitle, guestEmail, guestEmails, defaultConferencing }) {
  const start = nextHalfHour();
  const allGuests = [guestEmail, ...(guestEmails || [])].filter(Boolean);
  return {
    title: defaultTitle || '',
    date: todayIso(),
    start,
    end: addMinutes(start, 30),
    description: '',
    location: '',
    meetingUrl: '',
    guests: allGuests.join(', '),
    mode: defaultConferencing || 'none',
    repeat: false,
    repeatFreq: 'weekly',
    repeatCount: 4,
    custom_fields: {},
  };
}



/* ── Main component ───────────────────────────────────────────── */
export default function MeetingFormModal({
  open,
  onClose,
  defaultTitle = '',
  guestEmail = '',
  guestEmails = [],
  defaultConferencing = 'link',
  entityType,
  entityId,
  onCreated,
}) {
  const { t } = useTranslation('calendar');
  const MODE_OPTIONS = [
    { value: 'link', label: t('meetings.linkMode') },
    { value: 'google', label: t('meetings.modeGoogle') },
    { value: 'none', label: t('meetings.inPerson') },
  ];
  const { user } = useAuth();
  const sys = useSystemFieldConfig('meeting', ['title', 'meeting_date']);
  const [calendarStatus, setCalendarStatus] = useState(null);
  const [form, setForm] = useState(() =>
    buildEmptyForm({ defaultTitle, guestEmail, guestEmails, defaultConferencing })
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  const [createdMeeting, setCreatedMeeting] = useState(null);
  const [createdMode, setCreatedMode] = useState(null);
  const [copied, setCopied] = useState(false);
  const fetchedRef = useRef(false);
  const [contactQuery, setContactQuery] = useState('');
  const [contactResults, setContactResults] = useState([]);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [contactsLoading, setContactsLoading] = useState(false);
  // Internal attendees (teammates) — these are the in-app-notification recipients.
  const [teammateQuery, setTeammateQuery] = useState('');
  const [teammateResults, setTeammateResults] = useState([]);
  const [teammatesOpen, setTeammatesOpen] = useState(false);
  const [teammatesLoading, setTeammatesLoading] = useState(false);
  const [selectedTeammates, setSelectedTeammates] = useState([]);
  // "Related to" association — only used in the Quick Add case (no preset entity).
  const [relType, setRelType] = useState('contact');
  const [relId, setRelId] = useState('');
  const [relOptions, setRelOptions] = useState([]);
  const [relLoading, setRelLoading] = useState(false);

  // Fetch calendar connection status once per open
  useEffect(() => {
    if (!open || fetchedRef.current) return;
    fetchedRef.current = true;
    myCalendarService.getSettings()
      .then((res) => {
        const data = res.data?.data ?? res.data;
        setCalendarStatus(data?.google_calendar ?? { connected: false, configured: false });
      })
      .catch(() => setCalendarStatus({ connected: false, configured: false }));
  }, [open]);

  // Seed the form whenever the modal opens (or the prefill props change)
  useEffect(() => {
    if (!open) return;
    setForm(buildEmptyForm({ defaultTitle, guestEmail, guestEmails, defaultConferencing }));
    setSelectedTeammates([]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultTitle, guestEmail, defaultConferencing, JSON.stringify(guestEmails)]);

  // Reset everything on close
  useEffect(() => {
    if (open) return;
    setCalendarStatus(null);
    setSaving(false);
    setError('');
    setCreatedMeeting(null);
    setCreatedMode(null);
    setCopied(false);
    fetchedRef.current = false;
    setContactQuery('');
    setContactResults([]);
    setContactsOpen(false);
    setContactsLoading(false);
    setTeammateQuery('');
    setTeammateResults([]);
    setTeammatesOpen(false);
    setTeammatesLoading(false);
    setSelectedTeammates([]);
    setRelType('contact');
    setRelId('');
    setRelOptions([]);
  }, [open]);

  // "Related to" options for the Quick Add case (no preset entity): load the
  // chosen record type so the meeting can be linked to a Contact/Company/Deal.
  useEffect(() => {
    if (!open || entityType) return undefined;
    let active = true;
    setRelLoading(true);
    const svc = relType === 'company' ? companyService : relType === 'deal' ? dealService : contactService;
    svc.getAll({ per_page: 100 })
      .then((res) => {
        if (!active) return;
        const items = res.data?.items || res.data || [];
        setRelOptions(items.map((r) => ({
          value: String(r.id),
          label: relType === 'contact'
            ? (r.full_name || `${r.first_name || ''} ${r.last_name || ''}`.trim() || r.email || `Contact #${r.id}`)
            : relType === 'company'
              ? (r.name || `Company #${r.id}`)
              : (r.title || `Deal #${r.id}`),
        })));
      })
      .catch(() => { if (active) setRelOptions([]); })
      .finally(() => { if (active) setRelLoading(false); });
    return () => { active = false; };
  }, [open, entityType, relType]);

  // Contact picker (Google Meet mode): empty query loads all contacts; typing
  // runs a server-side search so it scales past the first page.
  useEffect(() => {
    if (!open || form.mode !== 'google') return;
    const q = contactQuery.trim();
    let active = true;
    setContactsLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await contactService.getAll({
          search: q || undefined,
          per_page: 100,
          sort_by: 'first_name',
          sort_order: 'asc',
        });
        if (active) setContactResults((res.data?.items || []).filter((c) => c.email));
      } catch {
        if (active) setContactResults([]);
      } finally {
        if (active) setContactsLoading(false);
      }
    }, q ? 250 : 0);
    return () => { active = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, form.mode, contactQuery]);

  // Teammate picker (all conferencing modes): empty query loads all assignable
  // org users; typing runs a server-side search. These become the meeting's
  // internal `attendees` — the in-app meeting-notification recipients.
  useEffect(() => {
    if (!open) return;
    const q = teammateQuery.trim();
    let active = true;
    setTeammatesLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await employeeService.getCrmAssignable({
          search: q || undefined,
          per_page: 100,
          sort_by: 'name',
          sort_order: 'asc',
        });
        if (active) setTeammateResults(res.data?.items || []);
      } catch {
        if (active) setTeammateResults([]);
      } finally {
        if (active) setTeammatesLoading(false);
      }
    }, q ? 250 : 0);
    return () => { active = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, teammateQuery]);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleStartChange = (e) => {
    const start = e.target.value;
    setForm((f) => ({ ...f, start, end: addMinutes(start, 30) }));
  };

  const addGuestFromContact = (c) => {
    const email = (c.email || '').trim();
    if (!email) return;
    const current = parseGuests(form.guests);
    if (!current.some((e) => e.toLowerCase() === email.toLowerCase())) {
      setForm((f) => ({ ...f, guests: [...current, email].join(', ') }));
    }
    // Keep the list open so several guests can be added in a row; the picked
    // contact drops out of the list because it's now an existing guest.
  };

  const addTeammate = (u) => {
    setSelectedTeammates((prev) =>
      prev.some((p) => p.id === u.id) ? prev : [...prev, u]
    );
  };

  const removeTeammate = (id) => {
    setSelectedTeammates((prev) => prev.filter((p) => p.id !== id));
  };

  const isConnected = calendarStatus?.connected;
  const mode = form.mode;

  // Hide contacts already added as guests from the picker list.
  const selectedEmails = parseGuests(form.guests).map((e) => e.toLowerCase());
  const visibleContacts = contactResults.filter(
    (c) => !selectedEmails.includes((c.email || '').toLowerCase())
  );

  // Teammate list: drop already-selected teammates and the current user
  // (the creator is always notified, so inviting yourself is redundant).
  const selectedTeammateIds = new Set(selectedTeammates.map((u) => u.id));
  const visibleTeammates = teammateResults.filter(
    (u) => !selectedTeammateIds.has(u.id) && u.id !== user?.id
  );
  const needsGoogle = mode === 'google' && calendarStatus !== null && !isConnected;
  const isDone = !!createdMeeting;

  const handleSubmit = async () => {
    // Map this form's state onto the built-in (system) field keys so admin
    // Required toggles in Settings → Custom Fields are enforced here too.
    // Mode-/repeat-specific keys are only included when their input is actually
    // rendered, so a required field hidden by the current mode can't dead-end submit.
    const sysValues = {
      title: form.title,
      meeting_date: form.date,
      description: form.description,
      start_time: form.start,
      end_time: form.end,
    };
    if (mode === 'none') sysValues.location = form.location;
    if (mode === 'link') sysValues.meeting_url = form.meetingUrl;
    if (form.repeat) sysValues.recurrence_frequency = form.repeatFreq;
    const sysErrors = sys.missingRequired(sysValues);
    const firstSysError = Object.values(sysErrors)[0];
    if (firstSysError) { setError(firstSysError); return; }

    if (!form.title.trim()) { setError(t('meetings.titleRequired')); return; }
    if (!form.date) { setError(t('meetings.dateRequired')); return; }
    if (!form.start || !form.end) { setError(t('meetings.startEndRequired')); return; }
    if (mode === 'google' && !isConnected) {
      setError(t('meetings.connectGoogleFailed'));
      return;
    }

    const payload = {
      title: form.title.trim(),
      meeting_date: form.date,
      start_time: form.start,
      end_time: form.end,
      description: form.description,
      entity_type: entityType || (relId ? relType : undefined),
      entity_id: entityId || (relId ? Number(relId) : undefined),
      custom_fields: form.custom_fields || {},
    };

    // Internal attendees → in-app meeting notifications (and, for Google Meet,
    // they're folded into the calendar event's invitees by the backend).
    if (selectedTeammates.length) {
      payload.attendees = selectedTeammates.map((u) => u.id);
    }

    if (mode === 'none') {
      payload.location = form.location;
    } else if (mode === 'link') {
      if (form.meetingUrl.trim()) payload.meeting_url = form.meetingUrl.trim();
    } else if (mode === 'google') {
      payload.create_google_meet = true;
      payload.guest_emails = parseGuests(form.guests);
      payload.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    }

    if (form.repeat) {
      payload.recurrence_frequency = form.repeatFreq;
      payload.recurrence_count = Math.max(2, Math.min(52, parseInt(form.repeatCount, 10) || 2));
    }

    setSaving(true);
    setError('');
    try {
      const res = await meetingService.create(payload);
      const meeting = res.data?.data ?? res.data;
      toast.success(t('meetings.scheduledToast'));
      onCreated?.(meeting);
      // Keep the in-modal panel only when there's a copyable link; otherwise close.
      if (meeting?.meeting_url) {
        setCreatedMeeting(meeting);
        setCreatedMode(mode);
      } else {
        onClose?.();
      }
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'the meeting' }));
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    if (!createdMeeting?.meeting_url) return;
    try {
      await navigator.clipboard.writeText(createdMeeting.meeting_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ignore */ }
  };

  const inputClass =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100';
  const labelClass = 'mb-1 block text-sm font-medium text-slate-700';

  const submitLabel = t('meetings.addMeeting');

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={t('meetings.addNewMeeting')}
      size="lg"
      placement="right"
      footer={
        isDone ? (
          <Button onClick={onClose}>{t('common:actions.done')}</Button>
        ) : (
          <>
            <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-700">
              {t('common:actions.cancel')}
            </button>
            <Button onClick={handleSubmit} disabled={saving || needsGoogle}>
              {saving ? t('meetings.scheduling') : submitLabel}
            </Button>
          </>
        )
      }
    >
      {/* Success */}
      {isDone ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-green-200 bg-green-50 p-5 text-center">
            <p className="text-base font-semibold text-green-800">{t('meetings.meetingScheduled')}</p>
            <p className="mt-1 text-sm text-green-700">{createdMeeting.title}</p>
          </div>

          {createdMode === 'google' && (
            createdMeeting.meeting_url ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('meetings.googleMeetLink')}</p>
                <div className="mt-2 flex items-center gap-2">
                  <a
                    href={createdMeeting.meeting_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 flex-1 truncate text-sm font-medium text-primary-600 hover:underline"
                  >
                    {createdMeeting.meeting_url}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? t('common:actions.copied') : t('common:actions.copy')}
                  </button>
                  <a
                    href={createdMeeting.meeting_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700"
                  >
                    {t('meetings.openLink')}
                  </a>
                </div>
              </div>
            ) : (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">
                {t('meetings.noMeetLink')}
              </p>
            )
          )}

          {createdMode === 'link' && createdMeeting.meeting_url && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('meetings.meetingLink')}</p>
              <div className="mt-2 flex items-center gap-2">
                <a
                  href={createdMeeting.meeting_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 flex-1 truncate text-sm font-medium text-primary-600 hover:underline"
                >
                  {createdMeeting.meeting_url}
                </a>
                <a
                  href={createdMeeting.meeting_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700"
                >
                  {t('meetings.openLink')}
                </a>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Compose form */
        <div className="space-y-4">
          {/* Error — shown at the top so the reason for a blocked submit is
              visible without scrolling to the footer. */}
          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
          )}

          {/* Title */}
          <div>
            <label className={labelClass}>{t('meetings.title')}<span className="ml-0.5 text-red-500">*</span></label>
            <input
              className={inputClass}
              placeholder={t('meetings.meetingTitlePlaceholder')}
              value={form.title}
              onChange={update('title')}
            />
          </div>

          {/* Related to (Quick Add only — when opened from a record this is preset) */}
          {!entityType && (
            <div>
              <label className={labelClass}>{t('meetings.relatedTo')}</label>
              <div className="flex gap-2">
                <Select
                  className="w-32 shrink-0"
                  value={relType}
                  onChange={(e) => { setRelType(e.target.value); setRelId(''); }}
                  options={[
                    { value: 'contact', label: t('meetings.relContact') },
                    { value: 'company', label: t('meetings.relCompany') },
                    { value: 'deal', label: t('meetings.relDeal') },
                  ]}
                />
                <Select
                  className="flex-1"
                  value={relId}
                  onChange={(e) => setRelId(e.target.value)}
                  options={[
                    { value: '', label: relLoading ? t('meetings.relatedLoading') : t('meetings.relatedNotLinked') },
                    ...relOptions,
                  ]}
                />
              </div>
              <p className="mt-1 text-xs text-slate-400">{t('meetings.relatedHint')}</p>
            </div>
          )}

          {/* Description */}
          {sys.isVisible('description') && (
            <div>
              <label className={labelClass}>{t('meetings.description')}{sys.isRequired('description') && <span className="ml-0.5 text-red-500">*</span>}</label>
              <textarea
                rows={3}
                className={inputClass}
                placeholder={t('meetings.agendaPlaceholder')}
                value={form.description}
                onChange={update('description')}
                required={sys.isRequired('description')}
              />
            </div>
          )}

          {/* Date + times */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={labelClass}>{t('meetings.date')}<span className="ml-0.5 text-red-500">*</span></label>
              <input
                type="date"
                className={inputClass}
                value={form.date}
                onChange={update('date')}
              />
            </div>
            {sys.isVisible('start_time') && (
              <div>
                <label className={labelClass}>{t('meetings.start')}{sys.isRequired('start_time') && <span className="ml-0.5 text-red-500">*</span>}</label>
                <input
                  type="time"
                  className={inputClass}
                  value={form.start}
                  onChange={handleStartChange}
                  required={sys.isRequired('start_time')}
                />
              </div>
            )}
            {sys.isVisible('end_time') && (
              <div>
                <label className={labelClass}>{t('meetings.end')}{sys.isRequired('end_time') && <span className="ml-0.5 text-red-500">*</span>}</label>
                <input
                  type="time"
                  className={inputClass}
                  value={form.end}
                  onChange={update('end')}
                  required={sys.isRequired('end_time')}
                />
              </div>
            )}
          </div>

          {/* Repeat / recurrence */}
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-700">{t('meetings.repeat')}</p>
                <p className="text-[11px] text-slate-400">{t('meetings.repeatHint')}</p>
              </div>
              <Toggle
                checked={form.repeat}
                onChange={(next) => setForm((f) => ({ ...f, repeat: next }))}
                label={t('meetings.repeat')}
              />
            </div>
            {form.repeat && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {sys.isVisible('recurrence_frequency') && (
                  <div>
                    <label className={labelClass}>{t('meetings.frequency')}{sys.isRequired('recurrence_frequency') && <span className="ml-0.5 text-red-500">*</span>}</label>
                    <Select
                      value={form.repeatFreq}
                      onChange={update('repeatFreq')}
                      required={sys.isRequired('recurrence_frequency')}
                      options={[
                        { value: 'daily', label: t('meetings.freqDaily') },
                        { value: 'weekly', label: t('meetings.freqWeekly') },
                        { value: 'monthly', label: t('meetings.freqMonthly') },
                      ]}
                    />

                  </div>
                )}
                <div>
                  <label className={labelClass}>{t('meetings.occurrences')}</label>
                  <input type="number" min="2" max="52" className={inputClass} value={form.repeatCount} onChange={update('repeatCount')} />
                </div>
              </div>
            )}
          </div>

          {/* Conferencing selector */}
          <div>
            <label className={labelClass}>{t('meetings.conferencing')}</label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {MODE_OPTIONS.map((opt) => {
                const active = mode === opt.value;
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

          {/* Mode-specific field */}
          {mode === 'none' && sys.isVisible('location') && (
            <div>
              <label className={labelClass}>{t('meetings.location')}{sys.isRequired('location') && <span className="ml-0.5 text-red-500">*</span>}</label>
              <input
                className={inputClass}
                placeholder={t('meetings.locationPlaceholder')}
                value={form.location}
                onChange={update('location')}
                required={sys.isRequired('location')}
              />
            </div>
          )}

          {mode === 'link' && sys.isVisible('meeting_url') && (
            <div>
              <label className={labelClass}>{t('meetings.meetingUrl')}{sys.isRequired('meeting_url') && <span className="ml-0.5 text-red-500">*</span>}</label>
              <input
                type="url"
                className={inputClass}
                placeholder="https://…"
                value={form.meetingUrl}
                onChange={update('meetingUrl')}
                required={sys.isRequired('meeting_url')}
              />
              <p className="mt-1 text-[11px] text-slate-400">{t('meetings.linkPasteHint')}</p>
            </div>
          )}

          {mode === 'google' && (
            <>
              <div className="relative">
                <label className={labelClass}>{t('meetings.addFromContacts')}</label>
                <input
                  className={inputClass}
                  placeholder={t('meetings.searchContactsPlaceholder')}
                  value={contactQuery}
                  onChange={(e) => setContactQuery(e.target.value)}
                  onFocus={() => setContactsOpen(true)}
                  onBlur={() => setTimeout(() => setContactsOpen(false), 150)}
                />
                {contactsOpen && (
                  <div className="absolute z-20 mt-1 max-h-52 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                    {contactsLoading ? (
                      <div className="flex items-center justify-center gap-2 py-3 text-xs text-slate-400"><Spinner className="h-4 w-4" /><span>{t('meetings.contactsLoading')}</span></div>
                    ) : visibleContacts.length === 0 ? (
                      <p className="px-3 py-2 text-sm text-slate-400">
                        {contactQuery.trim() ? t('meetings.noMatchingContacts') : t('meetings.noContactsEmail')}
                      </p>
                    ) : (
                      visibleContacts.map((c) => {
                        const name = [c.first_name, c.last_name].filter(Boolean).join(' ') || c.name || c.email;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => addGuestFromContact(c)}
                            className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50"
                          >
                            <span className="truncate font-medium text-slate-700">{name}</span>
                            <span className="truncate text-xs text-slate-400">{c.email}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className={labelClass}>{t('meetings.guests')}</label>
                <input
                  className={inputClass}
                  placeholder={t('meetings.guestsPlaceholder')}
                  value={form.guests}
                  onChange={update('guests')}
                />
                <p className="mt-1 text-[11px] text-slate-400">{t('meetings.googleModeHint')}</p>
              </div>

              {needsGoogle && (
                <div className="flex items-start gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-white shadow-sm">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
                      <path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z" fill="#4285F4"/>
                      <path d="M9 14h2v2H9zm4 0h2v2h-2zm-4 3h2v2H9z" fill="#34A853"/>
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{t('meetings.googleCalendar')}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t('meetings.googleConnectText')}
                    </p>
                    <Link
                      to="/settings?tab=integrations"
                      onClick={onClose}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-slate-800"
                    >
                      {t('meetings.connectGoogle')}
                    </Link>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Invite teammates — internal attendees. They get an in-app meeting
              notification (and, in Google Meet mode, a calendar invite too).
              Available for every conferencing mode. */}
          <div className="relative">
            <label className={labelClass}>{t('meetings.inviteTeammates')}</label>
            {selectedTeammates.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {selectedTeammates.map((u) => (
                  <span
                    key={u.id}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {u.name || u.email}
                    <button
                      type="button"
                      onClick={() => removeTeammate(u.id)}
                      className="text-slate-400 hover:text-slate-600"
                      aria-label={t('meetings.removeTeammate', { name: u.name || u.email })}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <input
              className={inputClass}
              placeholder={t('meetings.searchTeammatesPlaceholder')}
              value={teammateQuery}
              onChange={(e) => setTeammateQuery(e.target.value)}
              onFocus={() => setTeammatesOpen(true)}
              onBlur={() => setTimeout(() => setTeammatesOpen(false), 150)}
            />
            {teammatesOpen && (
              <div className="absolute z-20 mt-1 max-h-52 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                {teammatesLoading ? (
                  <div className="flex items-center justify-center gap-2 py-3 text-xs text-slate-400"><Spinner className="h-4 w-4" /><span>{t('meetings.teammatesLoading')}</span></div>
                ) : visibleTeammates.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-slate-400">
                    {teammateQuery.trim() ? t('meetings.noMatchingTeammates') : t('meetings.noTeammates')}
                  </p>
                ) : (
                  visibleTeammates.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => addTeammate(u)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      <span className="truncate font-medium text-slate-700">{u.name || u.email}</span>
                      <span className="truncate text-xs text-slate-400">{u.email}</span>
                    </button>
                  ))
                )}
              </div>
            )}
            <p className="mt-1 text-[11px] text-slate-400">
              {mode === 'google' ? t('meetings.teammateNoteGoogle') : t('meetings.teammateNote')}
            </p>
          </div>

          {/* Custom fields */}
          <div className="mt-6">
            <DynamicFormFields entityType="meeting" values={form} onChange={setForm} errors={{}} customOnly />
          </div>
        </div>
      )}
    </Modal>
  );
}
