// Shared date logic for the leave forms (HR → Leaves, the employee Leaves tab
// and HR → My Leave). "Specific Days" = hand-picked, possibly non-consecutive
// days (e.g. the 19th and the 21st); the API saves one request per run of
// consecutive days.
import i18n from '../i18n';
import { LEAVE_DURATION_OPTIONS } from '../constants/crmOptions';
import { formatDate } from './formatters';

export const SPECIFIC_DAYS = 'specific_days';

export const LEAVE_FORM_DURATIONS = [
  ...LEAVE_DURATION_OPTIONS,
  // Getter so the label resolves in the active language at access time.
  { value: SPECIFIC_DAYS, get label() { return i18n.t('common:leave.specificDays'); } },
];

/** Client-side checks for the date part of a leave form. */
export function leaveDateErrors(form) {
  const errors = {};
  if (form.duration_type === SPECIFIC_DAYS) {
    if (!form.dates?.length) errors.dates = i18n.t('common:leave.pickAtLeastOneDay');
    return errors;
  }
  if (!form.start_date) errors.start_date = i18n.t('common:leave.required');
  if (form.duration_type === 'multiple') {
    if (!form.end_date) errors.end_date = i18n.t('common:leave.requiredForMultiple');
    else if (form.start_date && form.end_date < form.start_date) errors.end_date = i18n.t('common:leave.mustBeOnOrAfterStart');
  }
  return errors;
}

/** The date fields of a leave create/update payload. */
export function leaveDatePayload(form) {
  if (form.duration_type === SPECIFIC_DAYS) {
    return { duration_type: SPECIFIC_DAYS, dates: [...(form.dates || [])].sort() };
  }
  return {
    duration_type: form.duration_type,
    start_date: form.start_date,
    end_date: form.duration_type === 'multiple' ? form.end_date : form.start_date,
  };
}

/**
 * Form values for the Custom Fields "required" check. Specific Days has no
 * start/end date (the picked days replace them), and only Multiple Days has an
 * end date (a full or half day is a single date), so those keys are left out
 * instead of failing a required check on a field the form doesn't use.
 */
export function leaveSystemFieldValues(form) {
  if (form.duration_type === SPECIFIC_DAYS) {
    const { start_date: _start, end_date: _end, ...rest } = form;
    return rest;
  }
  if (form.duration_type !== 'multiple') {
    const { end_date: _end, ...rest } = form;
    return rest;
  }
  return form;
}

export const HALF_DAY_DURATIONS = ['first_half', 'second_half'];

/** True for a First Half / Second Half leave. */
export function isHalfDayLeave(leave) {
  return HALF_DAY_DURATIONS.includes(leave?.duration_type);
}

/**
 * Compact date text for a leave row: "Oct 16, 2026 · ½ day" for a half day,
 * just the date for a single day, else "start → end".
 */
export function formatLeaveSpan(leave) {
  if (!leave?.start_date) return '';
  const start = formatDate(leave.start_date);
  if (isHalfDayLeave(leave)) return `${start} · ${i18n.t('common:leave.halfDay')}`;
  if (!leave.end_date || leave.end_date === leave.start_date) return start;
  return `${start} → ${formatDate(leave.end_date)}`;
}

/** Ids of the request(s) a create call made — one, or several for Specific Days. */
export function createdLeaveIds(res) {
  const data = res?.data;
  if (Array.isArray(data?.items)) return data.items.map((item) => item.id);
  return data?.id ? [data.id] : [];
}
