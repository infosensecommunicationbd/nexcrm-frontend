/**
 * Timezone options for the profile/settings dropdown. Each option's `value` is
 * a canonical IANA timezone id (what the backend stores, e.g. "America/New_York")
 * and `label` shows the UTC offset + a friendly city, e.g. "(UTC-05:00) New York".
 *
 * Offsets are the standard (non-DST) base offsets — they're for display/sorting
 * only; the IANA id is the source of truth.
 *
 * `keywords` (optional) adds extra searchable text — airport codes, abbreviations
 * and major cities — so e.g. typing "LAX" or "PST" finds Pacific Time.
 */
export const TIMEZONE_OPTIONS = [
  { value: 'Etc/GMT+12', label: '(UTC-12:00) International Date Line West' },
  { value: 'Etc/GMT+11', label: '(UTC-11:00) Coordinated Universal Time-11' },
  { value: 'America/Adak', label: '(UTC-10:00) Aleutian Islands' },
  { value: 'Pacific/Honolulu', label: '(UTC-10:00) Hawaii', keywords: 'HNL Honolulu Hawaii HST' },
  { value: 'Pacific/Marquesas', label: '(UTC-09:30) Marquesas Islands' },
  { value: 'America/Anchorage', label: '(UTC-09:00) Alaska', keywords: 'ANC Anchorage Alaska AKST' },
  { value: 'America/Los_Angeles', label: '(UTC-08:00) Pacific Time (US & Canada)', keywords: 'LAX SFO SEA SAN PDX LAS Los Angeles San Francisco Seattle San Diego Portland Las Vegas Pacific PST PDT' },
  { value: 'America/Tijuana', label: '(UTC-08:00) Baja California', keywords: 'TIJ Tijuana' },
  { value: 'America/Denver', label: '(UTC-07:00) Mountain Time (US & Canada)', keywords: 'DEN SLC Denver Salt Lake City Mountain MST MDT' },
  { value: 'America/Phoenix', label: '(UTC-07:00) Arizona', keywords: 'PHX Phoenix Arizona' },
  { value: 'America/Chicago', label: '(UTC-06:00) Central Time (US & Canada)', keywords: 'ORD MDW DFW DAL IAH Chicago Dallas Houston Central CST CDT' },
  { value: 'America/Mexico_City', label: '(UTC-06:00) Mexico City', keywords: 'MEX Mexico City' },
  { value: 'America/Regina', label: '(UTC-06:00) Saskatchewan' },
  { value: 'America/New_York', label: '(UTC-05:00) Eastern Time (US & Canada)', keywords: 'JFK LGA EWR BOS DCA IAD ATL MIA New York NYC Boston Washington Atlanta Miami Eastern EST EDT' },
  { value: 'America/Bogota', label: '(UTC-05:00) Bogota, Lima, Quito' },
  { value: 'America/Caracas', label: '(UTC-04:00) Caracas' },
  { value: 'America/Halifax', label: '(UTC-04:00) Atlantic Time (Canada)' },
  { value: 'America/Santiago', label: '(UTC-04:00) Santiago' },
  { value: 'America/St_Johns', label: '(UTC-03:30) Newfoundland' },
  { value: 'America/Sao_Paulo', label: '(UTC-03:00) Brasilia' },
  { value: 'America/Argentina/Buenos_Aires', label: '(UTC-03:00) Buenos Aires' },
  { value: 'Atlantic/South_Georgia', label: '(UTC-02:00) Mid-Atlantic' },
  { value: 'Atlantic/Azores', label: '(UTC-01:00) Azores' },
  { value: 'Atlantic/Cape_Verde', label: '(UTC-01:00) Cabo Verde' },
  { value: 'Etc/UTC', label: '(UTC+00:00) Coordinated Universal Time' },
  { value: 'Europe/London', label: '(UTC+00:00) London, Dublin, Lisbon', keywords: 'LHR LGW STN London Heathrow Gatwick Dublin DUB Lisbon LIS GMT BST' },
  { value: 'Africa/Casablanca', label: '(UTC+00:00) Casablanca', keywords: 'CMN Casablanca' },
  { value: 'Europe/Paris', label: '(UTC+01:00) Paris, Amsterdam, Berlin, Rome', keywords: 'CDG ORY Paris Amsterdam AMS Berlin BER Rome FCO Frankfurt FRA Munich MUC Milan CET' },
  { value: 'Europe/Madrid', label: '(UTC+01:00) Madrid', keywords: 'MAD Madrid Barcelona BCN' },
  { value: 'Africa/Lagos', label: '(UTC+01:00) West Central Africa' },
  { value: 'Europe/Athens', label: '(UTC+02:00) Athens, Bucharest' },
  { value: 'Europe/Helsinki', label: '(UTC+02:00) Helsinki, Kyiv' },
  { value: 'Africa/Cairo', label: '(UTC+02:00) Cairo' },
  { value: 'Africa/Johannesburg', label: '(UTC+02:00) Johannesburg' },
  { value: 'Europe/Istanbul', label: '(UTC+03:00) Istanbul' },
  { value: 'Europe/Moscow', label: '(UTC+03:00) Moscow, St. Petersburg' },
  { value: 'Asia/Riyadh', label: '(UTC+03:00) Riyadh, Kuwait' },
  { value: 'Asia/Tehran', label: '(UTC+03:30) Tehran' },
  { value: 'Asia/Dubai', label: '(UTC+04:00) Abu Dhabi, Dubai', keywords: 'DXB AUH Dubai Abu Dhabi' },
  { value: 'Asia/Baku', label: '(UTC+04:00) Baku' },
  { value: 'Asia/Kabul', label: '(UTC+04:30) Kabul' },
  { value: 'Asia/Karachi', label: '(UTC+05:00) Islamabad, Karachi', keywords: 'KHI ISB LHE Karachi Islamabad Lahore PKT' },
  { value: 'Asia/Tashkent', label: '(UTC+05:00) Tashkent' },
  { value: 'Asia/Kolkata', label: '(UTC+05:30) Chennai, Kolkata, Mumbai, New Delhi', keywords: 'DEL BOM BLR MAA HYD CCU Delhi Mumbai Bangalore Chennai Hyderabad India IST' },
  { value: 'Asia/Kathmandu', label: '(UTC+05:45) Kathmandu' },
  { value: 'Asia/Dhaka', label: '(UTC+06:00) Dhaka', keywords: 'DAC Dhaka Bangladesh' },
  { value: 'Asia/Almaty', label: '(UTC+06:00) Astana, Almaty' },
  { value: 'Asia/Yangon', label: '(UTC+06:30) Yangon (Rangoon)' },
  { value: 'Asia/Bangkok', label: '(UTC+07:00) Bangkok, Hanoi, Jakarta', keywords: 'BKK DMK Bangkok Hanoi HAN Jakarta CGK' },
  { value: 'Asia/Shanghai', label: '(UTC+08:00) Beijing, Shanghai, Hong Kong', keywords: 'PVG SHA PEK HKG Beijing Shanghai Hong Kong CST' },
  { value: 'Asia/Singapore', label: '(UTC+08:00) Singapore, Kuala Lumpur', keywords: 'SIN Singapore Kuala Lumpur KUL' },
  { value: 'Australia/Perth', label: '(UTC+08:00) Perth', keywords: 'PER Perth' },
  { value: 'Asia/Tokyo', label: '(UTC+09:00) Tokyo, Osaka, Sapporo', keywords: 'NRT HND KIX Tokyo Osaka Japan JST' },
  { value: 'Asia/Seoul', label: '(UTC+09:00) Seoul', keywords: 'ICN GMP Seoul Incheon' },
  { value: 'Australia/Adelaide', label: '(UTC+09:30) Adelaide' },
  { value: 'Australia/Darwin', label: '(UTC+09:30) Darwin' },
  { value: 'Australia/Sydney', label: '(UTC+10:00) Sydney, Melbourne, Canberra', keywords: 'SYD MEL Sydney Melbourne Canberra AEST' },
  { value: 'Australia/Brisbane', label: '(UTC+10:00) Brisbane', keywords: 'BNE Brisbane' },
  { value: 'Pacific/Guam', label: '(UTC+10:00) Guam, Port Moresby' },
  { value: 'Pacific/Norfolk', label: '(UTC+11:00) Norfolk Island' },
  { value: 'Pacific/Auckland', label: '(UTC+12:00) Auckland, Wellington', keywords: 'AKL Auckland Wellington WLG NZST' },
  { value: 'Pacific/Fiji', label: '(UTC+12:00) Fiji' },
  { value: 'Pacific/Tongatapu', label: "(UTC+13:00) Nuku'alofa" },
];

/**
 * IANA id → searchable keyword string (airport codes, abbreviations, cities).
 * Lets API-sourced timezone pickers (signup, company settings) reuse the same
 * "LAX"/"PST" keyword search this curated list provides, without dropping the
 * backend's full IANA list — attach `timezoneKeywords(value)` to each option.
 */
const TZ_KEYWORDS = Object.fromEntries(
  TIMEZONE_OPTIONS.filter((o) => o.keywords).map((o) => [o.value, o.keywords]),
);
export const timezoneKeywords = (value) => TZ_KEYWORDS[value];

/** Best-effort browser timezone, used as a sensible default when none is set. */
export function detectTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

/**
 * The standard timezone-picker options for a searchable Select, used everywhere
 * (Profile, Company Settings, Sign Up, Scheduling, …). Optionally prefixes a
 * blank "leading" option (e.g. "Select timezone" / "Workspace default") and —
 * crucially — keeps a saved value that isn't in the curated list selectable, so
 * we never silently drop a user's existing timezone.
 *
 * @param {string} [currentValue] the currently-saved IANA value (kept if unknown)
 * @param {string} [leadingLabel] label for a leading empty option (omit for none)
 */
export function timezoneOptionsFor(currentValue, leadingLabel) {
  const opts = [];
  if (leadingLabel) opts.push({ value: '', label: leadingLabel });
  if (currentValue && !TIMEZONE_OPTIONS.some((o) => o.value === currentValue)) {
    opts.push({ value: currentValue, label: currentValue });
  }
  return [...opts, ...TIMEZONE_OPTIONS];
}
