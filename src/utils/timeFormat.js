// Shared time-duration formatters for the time-tracking surfaces (My Time hub,
// project Time Logs tab, timer pill).
// i18n phase 2: formatDateTime uses the active UI locale; the HH:MM:SS / HH:MM
// clocks are locale-neutral digits, and formatHM's compact h/m unit letters are
// kept as-is (near-universal abbreviations, matching the previous behaviour).
import { activeLocale } from './formatters';

/** Seconds → "HH:MM:SS" (for a live running timer). */
export function formatHMS(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${sec}`;
}

/** Seconds → clock-style "HH:MM" (no seconds — for the attendance work-day clock). */
export function formatHHMM(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  return `${h}:${m}`;
}

/** Seconds → compact "Xh Ym" (omits a zero part). */
export function formatHM(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** Seconds → decimal hours rounded to 1dp (e.g. 2.5h). */
export function hoursFromSeconds(totalSeconds, dp = 1) {
  return Number(((Math.max(0, totalSeconds || 0)) / 3600).toFixed(dp));
}

export function formatDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(activeLocale(), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** A Date/ISO → value for an <input type="datetime-local">. */
export function toLocalInputValue(date) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
