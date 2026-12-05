// Single source of truth for Finance status/method colors + labels and the
// shared "outstanding amount" color rule. Previously these maps were copy-pasted
// across FinanceOverview/Summary and all five Finance list pages; centralizing
// them keeps the Badge colors and labels from drifting between screens.
//
// i18n phase 2 (enums namespace): the *_LABELS maps resolve through i18next
// at ACCESS time via getters, so consumers always see the ACTIVE language.
// Colors stay plain data. If the `enums` namespace is ever unavailable, the
// getter falls back to the bundled English strings.
import i18n from '../i18n';
import enEnums from '../locales/en/enums.json';

const tr = (key) => {
  const value = i18n.t(`enums:${key}`);
  if (value && value !== `enums:${key}`) return value;
  return key.split('.').reduce((acc, part) => (acc == null ? acc : acc[part]), enEnums);
};

const labelMap = (group, values) => {
  const map = {};
  for (const value of values) {
    Object.defineProperty(map, value, {
      enumerable: true,
      configurable: true,
      get: () => tr(`${group}.${value}`),
    });
  }
  return map;
};

// Invoices (and the Overview's invoice previews).
export const INVOICE_STATUS_COLORS = {
  draft: 'gray', sent: 'blue', overdue: 'red', partially_paid: 'yellow', paid: 'green', cancelled: 'gray',
};
export const INVOICE_STATUS_LABELS = labelMap('invoiceStatus', ['draft', 'sent', 'overdue', 'partially_paid', 'paid', 'cancelled']);

// Vendor cost records (the Overview also shows `unpaid` on its previews).
export const VENDOR_COST_STATUS_COLORS = {
  unpaid: 'red', partially_paid: 'yellow', paid: 'green', cancelled: 'gray',
};
export const VENDOR_COST_STATUS_LABELS = labelMap('vendorCostStatus', ['unpaid', 'partially_paid', 'paid', 'cancelled']);

// Client POs (sub-deals).
export const PO_STATUS_COLORS = {
  draft: 'gray', active: 'blue', in_progress: 'yellow', completed: 'green', cancelled: 'red', superseded: 'gray',
};
export const PO_STATUS_LABELS = labelMap('poStatus', ['draft', 'active', 'in_progress', 'completed', 'cancelled', 'superseded']);

// Internal project expenses (project Finance → Expenses).
export const EXPENSE_STATUS_COLORS = {
  pending: 'yellow', approved: 'blue', reimbursed: 'green', rejected: 'gray',
};
export const EXPENSE_STATUS_LABELS = labelMap('expenseStatus', ['pending', 'approved', 'reimbursed', 'rejected']);

// Payment methods (vendor + client payments).
export const PAYMENT_METHOD_LABELS = labelMap('paymentMethod', ['bank_transfer', 'cheque', 'cash', 'credit_card', 'other']);
export const PAYMENT_METHOD_COLORS = {
  bank_transfer: 'blue', cheque: 'yellow', cash: 'green', credit_card: 'navy', other: 'gray',
};

// Options array for <Select> payment-method pickers, derived from the label map so
// it can never drift from PAYMENT_METHOD_LABELS (dedupes the per-section copies).
// Each label is a getter, so the array stays live in the active language.
export const PAYMENT_METHOD_OPTIONS = Object.keys(PAYMENT_METHOD_LABELS).map((value) => ({
  value,
  get label() { return PAYMENT_METHOD_LABELS[value]; },
}));

/**
 * Color an outstanding / receivable amount: negative (over-collection or a data
 * anomaly) -> red, exactly zero (settled) -> green, positive (still owed) -> amber.
 */
export const outstandingColor = (value) => {
  const v = value ?? 0;
  if (v < 0) return 'text-red-600';
  if (v > 0) return 'text-yellow-600';
  return 'text-green-600';
};
