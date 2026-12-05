import { useTranslation } from 'react-i18next';
import Input from '../ui/Input';
import SpecificDaysPicker from './SpecificDaysPicker';
import { LEAVE_FORM_DURATIONS, SPECIFIC_DAYS } from '../../utils/leaveDates';

/**
 * The duration choice + matching date inputs of a leave form. "Specific Days"
 * (pick separate days on a calendar) is create-only — `allowSpecificDays` is
 * false when editing, because an existing request is always one range.
 * Multiple Days always shows its End Date (it can't be saved without one),
 * whatever the Custom Fields visibility setting says.
 */
export default function LeaveDurationFields({
  form,
  setForm,
  errors = {},
  setErrors,
  allowSpecificDays = true,
  idPrefix = 'leave',
}) {
  const { t } = useTranslation('hr');
  const options = LEAVE_FORM_DURATIONS.filter((o) => allowSpecificDays || o.value !== SPECIFIC_DAYS);
  // Changing a date (or the duration) clears its stale error right away.
  const set = (patch) => {
    setForm((current) => ({ ...current, ...patch }));
    if (!setErrors) return;
    const keys = 'duration_type' in patch ? ['start_date', 'end_date', 'dates'] : Object.keys(patch);
    setErrors((current) => {
      if (!keys.some((key) => current?.[key])) return current;
      const next = { ...current };
      keys.forEach((key) => delete next[key]);
      return next;
    });
  };
  const isMultiple = form.duration_type === 'multiple';

  return (
    <>
      <fieldset className="min-w-0">
        {/* float + clear keeps the legend laid out like the old label */}
        <legend className="float-start mb-2 block w-full text-sm font-medium text-slate-900">{t('leaves.selectDuration')}</legend>
        <div className="clear-start flex flex-wrap items-center gap-x-4 gap-y-2">
          {options.map(({ value, label }) => (
            <label key={value} className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="radio"
                name={`${idPrefix}-duration`}
                checked={form.duration_type === value}
                onChange={() => set({ duration_type: value })}
                className="text-primary-600"
              />
              {value === SPECIFIC_DAYS ? t('leaves.specificDays') : value === 'multiple' ? t('options.multiple') : value === 'first_half' ? t('options.firstHalf') : value === 'second_half' ? t('options.secondHalf') : value === 'full_day' ? t('options.fullDay') : label}
            </label>
          ))}
        </div>
      </fieldset>
      {form.duration_type === SPECIFIC_DAYS ? (
        <SpecificDaysPicker
          label={t('leaves.daysRequired')}
          value={form.dates || []}
          onChange={(dates) => set({ dates })}
          error={errors.dates}
        />
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <Input
            label={isMultiple ? t('leaves.startDateRequired') : `${t('fields.date')} *`}
            id={`${idPrefix}-start`}
            type="date"
            value={form.start_date || ''}
            onChange={(e) => set({ start_date: e.target.value })}
            error={errors.start_date}
          />
          {isMultiple ? (
            <Input
              label={t('leaves.endDateRequired')}
              id={`${idPrefix}-end`}
              type="date"
              min={form.start_date || undefined}
              value={form.end_date || ''}
              onChange={(e) => set({ end_date: e.target.value })}
              error={errors.end_date}
            />
          ) : null}
        </div>
      )}
    </>
  );
}
