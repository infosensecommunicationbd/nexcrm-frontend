import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Select from '../ui/Select';

/**
 * Sentinel for "set this field to empty/unassigned" — distinct from the
 * "leave unchanged" default. Pages that want an Unassigned choice on a
 * user/owner field include `{ value: BULK_UNASSIGNED, label: 'Unassigned' }`
 * in that field's options; the modal maps it to `null` in the patch.
 */
export const BULK_UNASSIGNED = '__null__';
const KEEP = '__keep__';

/** Shared pencil icon for the "Edit" entry in a selection bar. */
export const BULK_EDIT_ICON = (
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
  </svg>
);

/**
 * BulkEditModal — change one or more fields on every selected record at once.
 *
 * `fields` is `[{ key, label, options:[{value,label}] }]` (real enum/user options,
 * no blank row). Each field defaults to "— Leave unchanged —"; Apply emits a patch
 * containing only the fields the user actually set (BULK_UNASSIGNED → null).
 */
export default function BulkEditModal({ isOpen, onClose, count = 0, entityLabel, fields = [], applying = false, onApply }) {
  const { t } = useTranslation('records');
  const resolvedEntityLabel = entityLabel ?? t('bulk.recordsNoun');
  const [values, setValues] = useState({});

  useEffect(() => {
    if (isOpen) setValues({});
  }, [isOpen]);

  const patch = useMemo(() => {
    const out = {};
    fields.forEach((f) => {
      const v = values[f.key];
      if (v === undefined || v === KEEP || v === '') return;
      out[f.key] = v === BULK_UNASSIGNED ? null : v;
    });
    return out;
  }, [values, fields]);

  const changedCount = Object.keys(patch).length;
  const noun = count === 1
    ? (/ies$/.test(resolvedEntityLabel) ? resolvedEntityLabel.replace(/ies$/, 'y') : resolvedEntityLabel.replace(/s$/, ''))
    : resolvedEntityLabel;

  const handleApply = () => {
    if (applying || changedCount === 0) return;
    onApply?.(patch);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('bulk.editTitle', { count, noun })}
      size="md"
      placement="right"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={applying}>{t('common:actions.cancel')}</Button>
          <Button onClick={handleApply} disabled={applying || changedCount === 0}>
            {applying ? t('bulk.applying') : t('bulk.applyTo', { count })}
          </Button>
        </>
      )}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-500">
          {t('bulk.hint')}
        </p>
        {fields.map((f) => (
          <Select
            key={f.key}
            label={f.label}
            id={`bulk-edit-${f.key}`}
            options={[{ value: KEEP, label: t('bulk.leaveUnchanged') }, ...f.options]}
            value={values[f.key] ?? KEEP}
            onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
          />
        ))}
      </div>
    </Modal>
  );
}
