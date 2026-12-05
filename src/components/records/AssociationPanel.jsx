import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Select from '../ui/Select';

/**
 * Shared "Link existing OR create new" right-side panel for relation cards.
 * Generalizes the deal → project section so every record relation uses ONE UI.
 *
 * Props:
 *  - isOpen, onClose
 *  - title          modal title (e.g. "Add Contact to Company")
 *  - thing          lowercase noun for copy (e.g. "contact")
 *  - linkOptions    [{ value, label }] of existing records to link (excluding already-linked)
 *  - onLink(id)     awaited; link the selected existing record
 *  - createFields   [{ name, label, type?, options?, required?, placeholder? }] — the new-record form
 *  - onCreate(values) awaited; create + link a new record from the form values
 *  - saving         disables the action buttons while a request is in flight
 *  - error          inline error string (rendered at the top)
 */
export default function AssociationPanel({
  isOpen,
  onClose,
  title,
  thing = 'record',
  linkOptions = [],
  onLink,
  createFields = [],
  onCreate,
  saving = false,
  error = '',
}) {
  const { t } = useTranslation('records');
  const [linkId, setLinkId] = useState('');
  const [form, setForm] = useState({});

  // Reset the local form whenever the panel (re)opens.
  useEffect(() => {
    if (isOpen) {
      setLinkId('');
      setForm(Object.fromEntries(createFields.map((f) => [f.name, ''])));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const selectLinkOptions = useMemo(
    () => [{ value: '', label: t('association.selectThing', { thing }) }, ...linkOptions],
    [linkOptions, thing, t],
  );

  const requiredMissing = createFields.some((f) => f.required && !String(form[f.name] || '').trim());

  const setField = (name, value) => setForm((prev) => ({ ...prev, [name]: value }));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      placement="right"
      footer={<div className="flex justify-end"><Button variant="secondary" onClick={onClose}>{t('common:actions.close')}</Button></div>}
    >
      <div className="space-y-6">
        {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

        {onLink && (
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-700">{t('association.linkExisting', { thing })}</h4>
            <div className="flex items-end gap-2">
              <Select className="flex-1" label={thing.replace(/\b\w/, (l) => l.toUpperCase())} options={selectLinkOptions} value={linkId} onChange={(e) => setLinkId(e.target.value)} searchable="auto" />
              <Button onClick={() => onLink?.(linkId)} disabled={saving || !linkId}>{t('association.link')}</Button>
            </div>
          </div>
        )}

        {onCreate && createFields.length > 0 && (
          <div className={onLink ? 'border-t border-slate-100 pt-4' : ''}>
            <h4 className="mb-2 text-sm font-semibold text-slate-700">{onLink ? t('association.orCreateNew', { thing }) : t('association.createNew', { thing })}</h4>
            <div className="space-y-3">
              {createFields.map((f) => (
                f.options ? (
                  <Select
                    key={f.name}
                    label={f.label}
                    options={f.options}
                    value={form[f.name] || ''}
                    onChange={(e) => setField(f.name, e.target.value)}
                    required={f.required}
                  />
                ) : (
                  <Input
                    key={f.name}
                    label={f.label}
                    type={f.type || 'text'}
                    value={form[f.name] || ''}
                    onChange={(e) => setField(f.name, e.target.value)}
                    placeholder={f.placeholder}
                    required={f.required}
                  />
                )
              ))}
              <div className="flex justify-end">
                <Button onClick={() => onCreate?.(form)} disabled={saving || requiredMissing}>{t('association.createAndLink')}</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
