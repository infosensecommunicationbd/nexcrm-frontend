// Suffix shown after a plan's price ("$29 per user / month"). Shared by the
// in-app Subscription tab and the public landing page so the two never drift.
//
// i18n phase 2: values resolve through i18next at access time
// (`labels:PLAN_INTERVAL_*`), keeping the `PLAN_INTERVAL_LABELS[key]` pattern.
import i18n from '../i18n';
import enLabels from '../locales/en/labels.json';

const tr = (key) => {
  const value = i18n.t(`labels:${key}`);
  return value && value !== `labels:${key}` ? value : enLabels[key];
};

export const PLAN_INTERVAL_LABELS = {
  get monthly() { return tr('PLAN_INTERVAL_MONTHLY'); },
  get quarterly() { return tr('PLAN_INTERVAL_QUARTERLY'); },
  get yearly() { return tr('PLAN_INTERVAL_YEARLY'); },
  get one_time() { return tr('PLAN_INTERVAL_ONE_TIME'); },
};
