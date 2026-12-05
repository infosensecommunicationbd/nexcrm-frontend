import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import LoadingState from '../../components/ui/LoadingState';
import schedulingService from '../../services/schedulingService';
import { useTranslation } from 'react-i18next';

const guestTz = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
})();

const toYMD = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const shiftDate = (ymd, delta) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return toYMD(dt);
};

const longDate = (ymd) => {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric',
  });
};

const Icon = ({ d, className = 'h-4 w-4' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

const PATHS = {
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  globe: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM3.6 9h16.8M3.6 15h16.8M12 3a15 15 0 010 18 15 15 0 010-18z',
  video: 'M15 10l4.55-2.28A1 1 0 0121 8.62v6.76a1 1 0 01-1.45.9L15 14M5 6h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2z',
  phone: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.95.68l1.5 4.49a1 1 0 01-.5 1.21l-2.26 1.13a11 11 0 005.52 5.52l1.13-2.26a1 1 0 011.21-.5l4.49 1.5a1 1 0 01.68.95V19a2 2 0 01-2 2h-1C9.72 21 3 14.28 3 6V5z',
  pin: 'M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z',
  link: 'M13.828 10.172a4 4 0 010 5.656l-3 3a4 4 0 01-5.656-5.656l1.5-1.5M10.172 13.828a4 4 0 010-5.656l3-3a4 4 0 015.656 5.656l-1.5 1.5',
  hourglass: 'M6 2h12M6 22h12M8 2c0 4 8 6 8 10s-8 6-8 10M16 2c0 4-8 6-8 10s8 6 8 10',
  chevronLeft: 'M15 19l-7-7 7-7',
  chevronRight: 'M9 5l7 7-7 7',
  check: 'M5 13l4 4L19 7',
};

const LOCATION_META = {
  google_meet: { labelKey: 'public.booking.locations.google_meet', icon: PATHS.video },
  phone: { labelKey: 'public.booking.locations.phone', icon: PATHS.phone },
  in_person: { labelKey: 'public.booking.locations.in_person', icon: PATHS.pin },
  custom: { labelKey: 'public.booking.locations.custom', icon: PATHS.link },
};

function MetaRow({ icon, children }) {
  return (
    <div className="flex items-center gap-2.5 text-sm text-slate-600">
      <span className="text-slate-400"><Icon d={icon} /></span>
      <span className="min-w-0 truncate">{children}</span>
    </div>
  );
}

export default function BookingPage() {
  const { t } = useTranslation('admin');
  const { slug } = useParams();

  const [page, setPage] = useState(null);
  const [loadErr, setLoadErr] = useState(null);
  const [loading, setLoading] = useState(true);

  const [duration, setDuration] = useState(null);
  const [date, setDate] = useState(toYMD(new Date()));
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);

  const [guest, setGuest] = useState({ name: '', email: '', notes: '' });
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState(null);
  const [confirmation, setConfirmation] = useState(null);

  // Load the public page details.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const res = await schedulingService.getPublicPage(slug);
        if (!active) return;
        setPage(res.data);
        setDuration((res.data.duration_options || [])[0] ?? 30);
      } catch (err) {
        if (active) setLoadErr(err.response?.data?.message || t('public.booking.unavailableFallback'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [slug]);

  // Fetch slots whenever date or duration changes.
  useEffect(() => {
    if (!page || !duration || !date) return;
    let active = true;
    (async () => {
      try {
        setSlotsLoading(true);
        setSelectedSlot(null);
        const res = await schedulingService.getSlots(slug, { date, duration });
        if (active) setSlots(res.data?.slots || []);
      } catch {
        if (active) setSlots([]);
      } finally {
        if (active) setSlotsLoading(false);
      }
    })();
    return () => { active = false; };
  }, [page, slug, date, duration]);

  const today = toYMD(new Date());
  const maxDate = useMemo(() => {
    const rolling = page?.rolling_days || 30;
    return toYMD(new Date(Date.now() + rolling * 86400000));
  }, [page]);

  const canConfirm = !!selectedSlot && guest.name.trim() && guest.email.trim() && !submitting;

  const submit = async () => {
    setSubmitErr(null);
    if (!selectedSlot) return setSubmitErr(t('public.booking.pickTimeError'));
    if (!guest.name.trim()) return setSubmitErr(t('public.booking.enterNameError'));
    if (!guest.email.trim()) return setSubmitErr(t('public.booking.enterEmailError'));

    try {
      setSubmitting(true);
      const res = await schedulingService.book(slug, {
        date,
        time: selectedSlot.start,
        duration,
        guest_name: guest.name.trim(),
        guest_email: guest.email.trim(),
        guest_notes: guest.notes.trim() || null,
        guest_timezone: guestTz,
      });
      setConfirmation(res.data);
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message;
      if (status === 409) {
        setSubmitErr(msg || t('public.booking.slotTakenError'));
        setSelectedSlot(null);
        try {
          const res = await schedulingService.getSlots(slug, { date, duration });
          setSlots(res.data?.slots || []);
        } catch { /* ignore */ }
      } else {
        setSubmitErr(msg || t('public.booking.bookingFailedError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Shell>
        <LoadingState message={t('shared.loading')} className="py-12" spinnerClassName="h-8 w-8" />
      </Shell>
    );
  }
  if (loadErr) {
    return (
      <Shell>
        <div className="py-6 text-center">
          <h1 className="text-lg font-semibold text-slate-900">{t('public.unavailable')}</h1>
          <p className="mt-2 text-sm text-slate-500">{loadErr}</p>
        </div>
      </Shell>
    );
  }

  if (confirmation) {
    const when = confirmation.starts_at
      ? new Date(confirmation.starts_at).toLocaleString(undefined, {
          weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
        })
      : '';
    const loc = LOCATION_META[page.location_type] || LOCATION_META.custom;
    return (
      <Shell>
        <div className="py-2 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/50">
            <Icon d={PATHS.check} className="h-8 w-8 text-emerald-600" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">{t('public.booking.bookedTitle')}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {t('public.booking.bookedWith', { title: page.title, organizer: confirmation.organizer_name || page.organizer_name })}
          </p>

          <div className="mx-auto mt-5 max-w-sm space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-start">
            <MetaRow icon={PATHS.clock}>{when} ({guestTz})</MetaRow>
            <MetaRow icon={PATHS.hourglass}>{t('public.booking.minutes', { count: confirmation.duration_minutes })}</MetaRow>
            <MetaRow icon={loc.icon}>{t(loc.labelKey)}</MetaRow>
          </div>

          {confirmation.meeting_url ? (
            <a href={confirmation.meeting_url} target="_blank" rel="noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-700">
              <Icon d={PATHS.video} /> {t('public.booking.joinMeeting')}
            </a>
          ) : null}

          <p className="mt-5 text-xs text-slate-400">
            {t('public.booking.confirmationEmailed', { email: guest.email })}
          </p>
        </div>
      </Shell>
    );
  }

  const loc = LOCATION_META[page.location_type] || LOCATION_META.custom;
  const initial = (page.organizer_name || page.title || '?').trim().charAt(0).toUpperCase();
  const durations = page.duration_options || [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="h-1.5 w-full bg-gradient-to-r from-primary-500 to-indigo-500" />
        <div className="grid grid-cols-1 md:grid-cols-[340px_1fr]">
          {/* ── Left: meeting summary ── */}
          <div className="border-b border-slate-200 bg-slate-50/50 p-6 md:border-b-0 md:border-e sm:p-8">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-600 text-lg font-bold text-white shadow-sm">
              {initial}
            </div>
            <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">{page.organizer_name}</p>
            <h1 className="mt-1 text-2xl font-bold leading-tight text-slate-900">{page.title}</h1>
            {page.description ? <p className="mt-3 text-sm leading-relaxed text-slate-600">{page.description}</p> : null}

            <div className="mt-6 space-y-3">
              <MetaRow icon={PATHS.clock}>{duration ? t('public.booking.minutes', { count: duration }) : t('public.booking.flexibleDuration')}</MetaRow>
              <MetaRow icon={loc.icon}>{t(loc.labelKey)}</MetaRow>
              <MetaRow icon={PATHS.globe}>{page.timezone}</MetaRow>
              {page.min_notice_hours ? <MetaRow icon={PATHS.hourglass}>{t('public.booking.minNotice', { hours: page.min_notice_hours })}</MetaRow> : null}
            </div>

            {durations.length > 1 ? (
              <div className="mt-6">
                <p className="mb-2 text-xs font-medium text-slate-500">{t('public.booking.meetingLength')}</p>
                <div className="flex flex-wrap gap-2">
                  {durations.map((d) => (
                    <button key={d} type="button" onClick={() => setDuration(d)}
                      className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                        duration === d
                          ? 'border-primary-500 bg-primary-600 text-white shadow-sm'
                          : 'border-slate-300 bg-white text-slate-600 hover:border-primary-400 hover:bg-primary-50'
                      }`}>
                      {t('public.booking.durationMin', { count: d })}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* ── Right: scheduler (everything in one view) ── */}
          <div className="p-6 sm:p-8">
            {/* Date navigator */}
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">{t('public.booking.pickDateTime')}</h2>
              <div className="flex items-center gap-1">
                <button type="button" aria-label={t('public.booking.previousDay')}
                  onClick={() => setDate((d) => shiftDate(d, -1))}
                  disabled={date <= today}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-50 disabled:opacity-40">
                  <Icon d={PATHS.chevronLeft} />
                </button>
                <button type="button" aria-label={t('public.booking.nextDay')}
                  onClick={() => setDate((d) => shiftDate(d, 1))}
                  disabled={date >= maxDate}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-50 disabled:opacity-40">
                  <Icon d={PATHS.chevronRight} />
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium text-slate-700">{longDate(date)}</p>
              <input
                type="date"
                value={date}
                min={today}
                max={maxDate}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30"
              />
            </div>

            {/* Times */}
            <div className="mt-4">
              {slotsLoading ? (
                <LoadingState message={t('public.booking.loadingTimes')} className="py-8" spinnerClassName="h-8 w-8" />
              ) : slots.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center">
                  <p className="text-sm text-slate-500">{t('public.booking.noTimes')}</p>
                  <p className="mt-1 text-xs text-slate-400">{t('public.booking.tryAnotherDate')}</p>
                </div>
              ) : (
                <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto pe-1 sm:grid-cols-3">
                  {slots.map((s) => (
                    <button key={s.starts_at_utc} type="button" onClick={() => setSelectedSlot(s)}
                      className={`rounded-lg border px-2 py-2 text-sm font-medium transition-colors ${
                        selectedSlot?.start === s.start
                          ? 'border-primary-600 bg-primary-600 text-white shadow-sm'
                          : 'border-slate-300 text-slate-700 hover:border-primary-400 hover:bg-primary-50'
                      }`}>
                      {s.start}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Guest details — always visible so the whole flow is one view */}
            <div className="mt-6 border-t border-slate-200 pt-5">
              <h3 className="text-sm font-semibold text-slate-900">{t('public.booking.yourDetails')}</h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('shared.name')}</label>
                  <input value={guest.name} onChange={(e) => setGuest((g) => ({ ...g, name: e.target.value }))}
                    placeholder="Jane Doe"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('shared.email')}</label>
                  <input type="email" value={guest.email} onChange={(e) => setGuest((g) => ({ ...g, email: e.target.value }))}
                    placeholder="jane@example.com"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30" />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-600">{t('public.booking.notesOptional')}</label>
                  <textarea rows={2} value={guest.notes} onChange={(e) => setGuest((g) => ({ ...g, notes: e.target.value }))}
                    placeholder={t('public.booking.notesPlaceholder')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30" />
                </div>
              </div>

              {/* Selected summary + confirm */}
              {selectedSlot ? (
                <div className="mt-4 flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-700">
                  <Icon d={PATHS.clock} />
                  <span className="font-medium">{longDate(date)} · {selectedSlot.start} · {t('public.booking.durationMin', { count: duration })}</span>
                </div>
              ) : (
                <p className="mt-4 text-xs text-slate-400">{t('public.booking.selectTimeHint')}</p>
              )}

              {submitErr ? <p className="mt-3 text-sm text-rose-600">{submitErr}</p> : null}

              <button onClick={submit} disabled={!canConfirm}
                className="mt-3 w-full rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50">
                {submitting ? t('public.booking.booking') : selectedSlot ? t('public.booking.confirmBookingAt', { time: selectedSlot.start }) : t('public.booking.confirmBooking')}
              </button>
            </div>
          </div>
        </div>
      </div>
      <p className="mx-auto mt-4 max-w-5xl text-center text-xs text-slate-400">{t('public.poweredBy')}</p>
    </div>
  );
}

function Shell({ children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-slate-100 px-4 py-10">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">
        <div className="-mx-8 -mt-8 mb-6 h-1.5 w-[calc(100%+4rem)] bg-gradient-to-r from-primary-500 to-indigo-500" />
        {children}
      </div>
    </div>
  );
}
