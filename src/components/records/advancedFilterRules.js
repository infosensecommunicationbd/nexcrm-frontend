import i18n from '../../i18n';

// Shared helpers for the custom (advanced) filter rules built in
// AdvancedFiltersDrawer. A rule is { id, field, label, operator, value, logic }.

export const OPERATOR_OPTIONS = [
  { value: 'is', label: 'is', labelKey: 'operators.is' },
  { value: 'is_not', label: 'is not', labelKey: 'operators.isNot' },
  { value: 'contains', label: 'contains', labelKey: 'operators.contains' },
  { value: 'not_contains', label: "doesn't contain", labelKey: 'operators.notContains' },
  { value: 'is_empty', label: 'is empty', labelKey: 'operators.isEmpty' },
  { value: 'is_not_empty', label: 'is not empty', labelKey: 'operators.isNotEmpty' },
];

export const VALUELESS_OPERATORS = ['is_empty', 'is_not_empty'];

// A rule only filters once it is complete: a value-based operator with no value
// yet (a rule that was just added) is ignored instead of hiding every row.
export function isActiveFilterRule(rule) {
  if (!rule?.field) return false;
  if (VALUELESS_OPERATORS.includes(rule.operator)) return true;
  return String(rule.value ?? '').trim() !== '';
}

export function describeFilterRule(rule) {
  const label = rule.label || rule.field;
  const operatorOption = OPERATOR_OPTIONS.find((option) => option.value === rule.operator);
  const operator = operatorOption ? (operatorOption.labelKey ? i18n.t(`records:${operatorOption.labelKey}`) : operatorOption.label) : rule.operator;
  if (VALUELESS_OPERATORS.includes(rule.operator)) return `${label} ${operator}`;
  return `${label} ${operator} "${String(rule.value ?? '').trim()}"`;
}
