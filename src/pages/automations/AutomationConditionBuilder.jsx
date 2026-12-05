import { useTranslation } from 'react-i18next';
import { Button, Input, Select } from '../../components';
import { CONDITION_OPERATORS, getConditionFieldsForScope } from './automationConstants';


export default function AutomationConditionBuilder({ conditions = [], onChange, scope = '', fields = null }) {
  const { t } = useTranslation('automations');
  const operatorOptions = [
    { value: '', label: t('conditions.selectOperator') },
    ...CONDITION_OPERATORS,
  ];
  const WEEKDAY_OPTIONS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    .map((d) => ({ value: d, label: t(`weekdays.${d}`) }));
  // `fields` (from the live automation catalog, when the caller has it) wins over the
  // static per-scope fallback, so backend catalog additions show up without a redeploy.
  const fieldOptions = (fields && fields.length ? fields : getConditionFieldsForScope(scope));
  const hasFieldSchema = fieldOptions.length > 0;
  const fieldSelectOptions = [{ value: '', label: t('conditions.selectField') }, ...fieldOptions];

  const addCondition = () => {
    onChange([...conditions, { field: '', operator: 'is', value: '', logic: 'and' }]);
  };

  const updateCondition = (index, key, value) => {
    const updated = conditions.map((c, i) => (i === index ? { ...c, [key]: value } : c));
    onChange(updated);
  };

  const removeCondition = (index) => {
    onChange(conditions.filter((_, i) => i !== index));
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-semibold text-slate-800">{t('conditions.heading')}</h4>
        <Button size="sm" variant="secondary" onClick={addCondition}>
          {t('conditions.add')}
        </Button>
      </div>

      {conditions.length === 0 ? (
        <p className="text-sm text-slate-400 italic">{t('conditions.empty')}</p>
      ) : (
        <div className="space-y-3">
          {conditions.map((condition, index) => (
            <div key={index} className="flex items-start gap-2 p-3 bg-slate-50 rounded-lg border border-slate-200">
              {index > 0 && (
                <Select
                  id={`logic-${index}`}
                  value={condition.logic || 'and'}
                  onChange={(e) => updateCondition(index, 'logic', e.target.value)}
                  options={[
                    { value: 'and', label: t('conditions.and') },
                    { value: 'or', label: t('conditions.or') },
                  ]}
                  className="w-20 shrink-0"
                />
              )}
              <div className="flex-1 grid grid-cols-3 gap-2">
                {hasFieldSchema ? (
                  <Select
                    id={`field-${index}`}
                    value={condition.field || ''}
                    onChange={(e) => updateCondition(index, 'field', e.target.value)}
                    options={fieldSelectOptions}
                    creatable
                  />
                ) : (
                  <Input
                    id={`field-${index}`}
                    value={condition.field}
                    onChange={(e) => updateCondition(index, 'field', e.target.value)}
                    placeholder={t('conditions.fieldPlaceholder')}
                  />
                )}
                <Select
                  id={`operator-${index}`}
                  value={condition.operator}
                  onChange={(e) => updateCondition(index, 'operator', e.target.value)}
                  options={operatorOptions}
                />
                {!['is_empty', 'is_not_empty', 'changed'].includes(condition.operator) && (
                  condition.field === 'day_of_week' ? (
                    <Select
                      id={`value-${index}`}
                      value={condition.value || ''}
                      onChange={(e) => updateCondition(index, 'value', e.target.value)}
                      options={[{ value: '', label: t('fields.selectDay') }, ...WEEKDAY_OPTIONS]}
                    />
                  ) : condition.field === 'time' ? (
                    <Input
                      id={`value-${index}`}
                      type="time"
                      step="3600"
                      value={condition.value || ''}
                      onChange={(e) => updateCondition(index, 'value', e.target.value)}
                    />
                  ) : condition.field === 'day_of_month' ? (
                    <Input
                      id={`value-${index}`}
                      type="number"
                      min="1"
                      max="31"
                      value={condition.value || ''}
                      onChange={(e) => updateCondition(index, 'value', e.target.value)}
                      placeholder="1-31"
                    />
                  ) : (
                    <Input
                      id={`value-${index}`}
                      value={condition.value}
                      onChange={(e) => updateCondition(index, 'value', e.target.value)}
                      placeholder={['in', 'not_in'].includes(condition.operator) ? t('conditions.commaValues') : t('conditions.value')}
                    />
                  )
                )}
              </div>
              <button
                onClick={() => removeCondition(index)}
                className="flex-shrink-0 p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                title={t('conditions.remove')}
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
