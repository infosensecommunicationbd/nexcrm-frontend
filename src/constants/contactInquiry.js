/**
 * Public "Contact Us" form + super-admin Contact Inquiries inbox — shared enums.
 * Values mirror the backend `ContactInquiry::TOPICS` / `::STATUSES`.
 *
 * i18n phase 2: every `label` is a getter resolving through i18next at access
 * time (`labels:CONTACT_TOPIC_*` / `labels:INQUIRY_STATUS_*`, reusing the
 * existing IN_PROGRESS / CLOSED label keys), so the exported shapes —
 * option arrays and value→label maps — are unchanged for consumers.
 * (Previously the *_LABELS maps were built with Object.fromEntries at module
 * load; they are now getter-backed objects with the same keys.)
 */
import i18n from '../i18n';
import enLabels from '../locales/en/labels.json';

const tr = (key) => {
  const value = i18n.t(`labels:${key}`);
  return value && value !== `labels:${key}` ? value : enLabels[key];
};

const option = (value, labelKey) => ({
  value,
  get label() { return tr(labelKey); },
});

export const CONTACT_TOPIC_OPTIONS = [
  option('sales', 'CONTACT_TOPIC_SALES'),
  option('product', 'CONTACT_TOPIC_PRODUCT'),
  option('support', 'CONTACT_TOPIC_SUPPORT'),
  option('billing', 'CONTACT_TOPIC_BILLING'),
  option('partnership', 'CONTACT_TOPIC_PARTNERSHIP'),
  option('other', 'CONTACT_TOPIC_OTHER'),
];

export const CONTACT_TOPIC_LABELS = {
  get sales() { return tr('CONTACT_TOPIC_SALES'); },
  get product() { return tr('CONTACT_TOPIC_PRODUCT'); },
  get support() { return tr('CONTACT_TOPIC_SUPPORT'); },
  get billing() { return tr('CONTACT_TOPIC_BILLING'); },
  get partnership() { return tr('CONTACT_TOPIC_PARTNERSHIP'); },
  get other() { return tr('CONTACT_TOPIC_OTHER'); },
};

export const INQUIRY_STATUS_OPTIONS = [
  option('new', 'INQUIRY_STATUS_NEW'),
  option('in_progress', 'IN_PROGRESS'),
  option('replied', 'INQUIRY_STATUS_REPLIED'),
  option('closed', 'CLOSED'),
];

export const INQUIRY_STATUS_LABELS = {
  get new() { return tr('INQUIRY_STATUS_NEW'); },
  get in_progress() { return tr('IN_PROGRESS'); },
  get replied() { return tr('INQUIRY_STATUS_REPLIED'); },
  get closed() { return tr('CLOSED'); },
};

export const INQUIRY_STATUS_BADGE_COLOR = {
  new: 'blue',
  in_progress: 'yellow',
  replied: 'green',
  closed: 'gray',
};
