/**
 * Shared language list for the profile language picker (and future reuse — e.g.
 * the HR employee form's language field). Values are human-readable language
 * NAMES (e.g. "English"), matching what HR employee records already store
 * (HrEmployeeAdd's `langOpts`), so the two surfaces stay consistent.
 */
export const LANGUAGE_OPTIONS = [
  { value: 'English', label: 'English' },
  { value: 'Spanish', label: 'Spanish' },
  { value: 'French', label: 'French' },
  { value: 'German', label: 'German' },
  { value: 'Portuguese', label: 'Portuguese' },
  { value: 'Italian', label: 'Italian' },
  { value: 'Dutch', label: 'Dutch' },
  { value: 'Russian', label: 'Russian' },
  { value: 'Arabic', label: 'Arabic' },
  { value: 'Hindi', label: 'Hindi' },
  { value: 'Bengali', label: 'Bengali' },
  { value: 'Urdu', label: 'Urdu' },
  { value: 'Chinese', label: 'Chinese' },
  { value: 'Japanese', label: 'Japanese' },
  { value: 'Korean', label: 'Korean' },
  { value: 'Turkish', label: 'Turkish' },
  { value: 'Vietnamese', label: 'Vietnamese' },
  { value: 'Thai', label: 'Thai' },
  { value: 'Indonesian', label: 'Indonesian' },
  { value: 'Polish', label: 'Polish' },
];

/**
 * Language-picker options for a searchable Select. Optionally prefixes a leading
 * empty option, and — crucially — keeps a saved value that isn't in the curated
 * list selectable, so we never silently drop a user's existing language.
 * (Mirrors `timezoneOptionsFor` in ./timezones.js.)
 *
 * @param {string} [currentValue] the currently-saved language (kept if unknown)
 * @param {string} [leadingLabel] label for a leading empty option (omit for none)
 */
export function languageOptionsFor(currentValue, leadingLabel) {
  const opts = [];
  if (leadingLabel) opts.push({ value: '', label: leadingLabel });
  if (currentValue && !LANGUAGE_OPTIONS.some((o) => o.value === currentValue)) {
    opts.push({ value: currentValue, label: currentValue });
  }
  return [...opts, ...LANGUAGE_OPTIONS];
}
