import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import Textarea from '../../components/ui/Textarea';
import Select from '../../components/ui/Select';
import Button from '../../components/ui/Button';
import { folderOptions } from './vaultAccess';
import vaultService from '../../services/vaultService';
import { buildOtpauthUri } from '../../utils/totp';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import AppIcon from './AppIcon';
import { useTranslation } from 'react-i18next';

const EMPTY = {
  name: '',
  access_link: '',
  username: '',
  url: '',
  icon: '',
  secret: '',
  notes: '',
  otpauth: '',
  backup_codes: '',
  vault_folder_id: '',
};

/**
 * Split a raw pasted/uploaded block into individual backup codes — mirrors the
 * server parser (newlines, commas, tabs, and grid columns of 2+ spaces, while
 * keeping a single space inside a code). Used for the live "N codes detected"
 * count so the field confirms what will be saved.
 */
function parseBackupCodes(raw) {
  return (raw || '')
    .split(/[\r\n,\t]+|\s{2,}/)
    .map((c) => c.trim())
    .filter(Boolean);
}

/** Decode the QR code in an image file -> its embedded otpauth string (or null). */
function imageFileToQrText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const result = jsQR(data, width, height);
        resolve(result ? result.data : null);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/** Read an image file and downscale it to a small square PNG data URI. */
function fileToIconDataUrl(file, size = 64) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const scale = Math.min(size / img.width, size / img.height) || 1;
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/** A labelled group of fields with a divider between sections. */
function FormSection({ title, children }) {
  return (
    <section className="border-t border-slate-200 pt-5 first:border-t-0 first:pt-0">
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</h3>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

/**
 * Create / edit a vault item. `type` is 'subscription' or 'login'.
 * Security: secret/notes are never pre-filled (encrypted, reveal-only). On edit,
 * leaving them blank preserves the stored value; typing replaces it.
 */
// Which input each "Add / Replace …" button on the detail page should land on.
const FOCUS_IDS = {
  secret: 'vi-secret',
  notes: 'vi-notes',
  totp: 'vi-otpauth',
  backup_codes: 'vi-backup',
};

export default function VaultItemFormModal({ isOpen, onClose, onSaved, type, item, folders = [], defaultFolderId = '', focusField = null }) {
  const { t } = useTranslation('billing');
  const isEdit = Boolean(item);
  const isSubscription = type === 'subscription';
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [iconChanged, setIconChanged] = useState(false);
  const otpFileInput = useRef(null);

  // Jump straight to the requested encrypted field (after the drawer animates in).
  useEffect(() => {
    if (!isOpen || !focusField) return undefined;
    const id = FOCUS_IDS[focusField];
    if (!id) return undefined;
    const t = setTimeout(() => {
      const el = document.getElementById(id);
      if (el) {
        el.focus();
        el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      }
    }, 120);
    return () => clearTimeout(t);
  }, [isOpen, focusField]);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setIconChanged(false);
    if (item) {
      setForm({
        ...EMPTY,
        name: item.name || '',
        access_link: item.access_link || '',
        username: item.username || '',
        url: item.url || '',
        icon: item.icon_url || '',
        vault_folder_id: item.vault_folder_id ? String(item.vault_folder_id) : '',
        // secret/notes intentionally left blank — never fetched
      });
    } else {
      setForm({ ...EMPTY, vault_folder_id: defaultFolderId ? String(defaultFolderId) : '' });
    }
  }, [isOpen, item]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleIconFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setErrors((x) => ({ ...x, icon: t('vaultForm.imageFilesOnly') })); return; }
    if (file.size > 5 * 1024 * 1024) { setErrors((x) => ({ ...x, icon: t('vaultForm.max5mb') })); return; }
    try {
      const dataUrl = await fileToIconDataUrl(file, 64);
      setForm((f) => ({ ...f, icon: dataUrl }));
      setIconChanged(true);
      setErrors((x) => ({ ...x, icon: undefined }));
    } catch {
      setErrors((x) => ({ ...x, icon: t('vaultForm.couldNotReadImage') }));
    }
  };

  const removeIcon = () => { setForm((f) => ({ ...f, icon: '' })); setIconChanged(true); };

  const handleOtpQrFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setErrors((x) => ({ ...x, otpauth: t('vaultForm.imageFilesOnly') })); return; }
    try {
      const text = await imageFileToQrText(file);
      if (text && /^otpauth:\/\//i.test(text.trim())) {
        setForm((f) => ({ ...f, otpauth: text.trim() }));
        setErrors((x) => ({ ...x, otpauth: undefined }));
      } else {
        setErrors((x) => ({ ...x, otpauth: t('vaultForm.noQrFound') }));
      }
    } catch {
      setErrors((x) => ({ ...x, otpauth: t('vaultForm.couldNotReadImage') }));
    }
  };

  // Read a plain-text file of backup codes — the file is the full set, so it
  // replaces the field (parsed to one clean code per line) and the live count
  // below confirms how many were found.
  const handleBackupFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1024 * 1024) { setErrors((x) => ({ ...x, backup_codes: t('vaultForm.max1mb') })); return; }
    try {
      const text = await file.text();
      const codes = parseBackupCodes(text);
      if (!codes.length) { setErrors((x) => ({ ...x, backup_codes: t('vaultForm.noCodesFound') })); return; }
      setForm((f) => ({ ...f, backup_codes: codes.join('\n') }));
      setErrors((x) => ({ ...x, backup_codes: undefined }));
    } catch {
      setErrors((x) => ({ ...x, backup_codes: t('vaultForm.couldNotReadFile') }));
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = t('vaultForm.required');
    setErrors(errs);
    if (Object.keys(errs).length) return;

    // Build payload: always include type + metadata; include secret/notes only
    // when the user actually typed a value (blank => preserve on edit).
    const payload = { type, name: form.name.trim() };
    const metaKeys = isSubscription
      ? ['access_link', 'username']
      : ['username', 'url'];
    metaKeys.forEach((k) => {
      payload[k] = form[k] === '' ? null : form[k];
    });
    if (iconChanged) payload.icon = form.icon || null;
    // Folder: always sent on create; on edit only when it actually changed.
    const folderIdValue = form.vault_folder_id ? Number(form.vault_folder_id) : null;
    if (!isEdit || folderIdValue !== (item?.vault_folder_id ?? null)) payload.vault_folder_id = folderIdValue;
    if (form.secret !== '') payload.secret = form.secret;
    if (form.notes !== '') payload.notes = form.notes;
    if (form.otpauth !== '') {
      const otp = form.otpauth.trim();
      payload.totp = otp.startsWith('otpauth://') ? otp : buildOtpauthUri({ secret: otp, issuer: form.name });
    }
    // Replace the whole code list only when the user entered something; blank
    // on edit preserves the stored codes + their used markers.
    if (form.backup_codes.trim() !== '') payload.backup_codes = form.backup_codes;

    setSaving(true);
    try {
      if (isEdit) {
        await vaultService.updateItem(item.id, payload);
      } else {
        await vaultService.createItem(payload);
      }
      onSaved?.();
      onClose?.();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length) {
        setErrors(fieldErrors);
      } else {
        setErrors({ general: getErrorMessage(err, { action: 'save', entity: 'the item' }) });
      }
    } finally {
      setSaving(false);
    }
  };

  const title = isEdit ? t('vaultForm.editItem', { kind: isSubscription ? t('vaultForm.kindApp') : t('vaultForm.kindCredential') }) : t('vaultForm.addItem', { kind: isSubscription ? t('vaultForm.kindApp') : t('vaultForm.kindCredential') });
  const secretLabel = isSubscription ? t('vaultForm.passwordApiKey') : t('vaultForm.secretPassword');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="lg"
      placement="right"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>{t('common:actions.cancel')}</Button>
          <Button onClick={handleSubmit} disabled={saving}>{saving ? t('common:actions.saving') : (isEdit ? t('common:actions.save') : (isSubscription ? t('vaultForm.addNewApp') : t('vaultForm.addCredential')))}</Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {errors.general && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errors.general}</div>
        )}

        <FormSection title={t('vaultForm.basics')}>
          <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-500">
            {isSubscription
              ? t('vaultForm.subscriptionHint')
              : t('vaultForm.loginHint')}
          </div>
          <Input label={t('vaultForm.name', { defaultValue: 'Name' })} id="vi-name" value={form.name} onChange={set('name')} error={errors.name} required
            placeholder={isSubscription ? t('vaultForm.namePlaceholderSub') : t('vaultForm.namePlaceholderLogin')} />

          <div>
            <Select
              label={t('vaultForm.folder')}
              id="vi-folder"
              options={folderOptions(folders, item?.folder)}
              value={form.vault_folder_id}
              onChange={set('vault_folder_id')}
              error={errors.vault_folder_id}
            />
            <p className="mt-1 text-xs text-slate-400">{t('vaultForm.folderHint')}</p>
          </div>

          {/* Icon — auto from link by default, or upload a custom one. The Remove
              slot is reserved (invisible) so toggling it doesn't shift the row. */}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-900">{isSubscription ? t('vaultForm.appLogo') : t('vaultForm.icon')}</label>
            <div className="flex items-center gap-3">
              <AppIcon name={form.name || '?'} url={isSubscription ? form.access_link : form.url} iconUrl={form.icon} size={44} />
              <label className="cursor-pointer rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:border-primary-400 hover:bg-slate-50">
                {t('vaultForm.uploadLogo')}
                <input type="file" accept="image/*" className="hidden" onChange={handleIconFile} />
              </label>
              <button
                type="button"
                onClick={removeIcon}
                className={`text-sm text-red-500 transition-colors hover:text-red-700 ${form.icon ? '' : 'invisible'}`}
              >
                {t('vaultForm.remove')}
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">{t('vaultForm.iconHint')}</p>
            {errors.icon && <p className="mt-1 text-sm text-red-600">{errors.icon}</p>}
          </div>

          {isSubscription && (
            <Input label={t('vaultForm.accessLink')} id="vi-link" value={form.access_link} onChange={set('access_link')} placeholder="https://login…" />
          )}
        </FormSection>

        <FormSection title={t('vaultForm.credentials')}>
          {isSubscription ? (
            <Input label={t('vaultForm.usernameEmail')} id="vi-username" value={form.username} onChange={set('username')} placeholder="account@company.com" />
          ) : (
            <>
              <Input label={t('vaultForm.username')} id="vi-username" value={form.username} onChange={set('username')} placeholder={t('vaultForm.usernamePlaceholder')} />
              <Input label={t('vaultForm.url')} id="vi-url" value={form.url} onChange={set('url')} placeholder="https://… or ssh://…" />
            </>
          )}

          <Input
            label={secretLabel}
            id="vi-secret"
            type="password"
            value={form.secret}
            onChange={set('secret')}
            placeholder={isEdit ? t('vaultForm.leaveBlankKeep') : ''}
          />

          <div>
            <Textarea
              label={t('vaultForm.notes')}
              id="vi-notes"
              rows={3}
              value={form.notes}
              onChange={set('notes')}
              placeholder={isEdit ? t('vaultForm.leaveBlankKeep') : t('vaultForm.notesPlaceholder')}
            />
            <p className="mt-1 text-xs text-slate-400">{t('vaultForm.notesHint')}</p>
          </div>
        </FormSection>

        {/* Authenticator (2FA) — write-only, mirrors the secret field. Stores the
            full otpauth:// seed (encrypted) so the rotating code + QR can be shown later. */}
        <FormSection title={t('vaultForm.twoFactor')}>
          <div>
            <label htmlFor="vi-otpauth" className="mb-1 block text-sm font-medium text-slate-900">{t('vaultForm.setupKey')}</label>
            <div className="flex items-center gap-2">
              <Input
                id="vi-otpauth"
                type="password"
                value={form.otpauth}
                onChange={set('otpauth')}
                error={errors.otpauth}
                placeholder={t('vaultForm.otpauthPlaceholder')}
                className="flex-1"
              />
              <Button variant="secondary" onClick={() => otpFileInput.current?.click()}>{t('vaultForm.uploadQr')}</Button>
              <input ref={otpFileInput} type="file" accept="image/*" className="hidden" onChange={handleOtpQrFile} />
            </div>
            <p className="mt-1 text-xs text-slate-400">{t('vaultForm.setupHint')}</p>
          </div>
        </FormSection>

        {/* Backup / recovery codes — the one-time codes a provider gives you when
            you turn on 2FA. Stored encrypted; shown (and marked used) via Reveal. */}
        <FormSection title={t('vaultForm.backupCodes')}>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="vi-backup" className="block text-sm font-medium text-slate-900">{t('vaultForm.recoveryCodes')}</label>
              <label className="cursor-pointer text-xs font-medium text-primary-600 hover:text-primary-700">
                {t('vaultForm.uploadTxt')}
                <input type="file" accept=".txt,text/plain" className="hidden" onChange={handleBackupFile} />
              </label>
            </div>
            <textarea
              id="vi-backup"
              rows={4}
              value={form.backup_codes}
              onChange={set('backup_codes')}
              placeholder={isEdit ? t('vaultForm.leaveBlankKeepCodes') : t('vaultForm.backupPlaceholder')}
              className="block w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 placeholder-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            {parseBackupCodes(form.backup_codes).length > 0 && (
              <p className="mt-1 text-xs font-medium text-emerald-600">
                {t('vaultForm.codesDetected', { count: parseBackupCodes(form.backup_codes).length })}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-400">{t('vaultForm.backupHint')}</p>
            {errors.backup_codes && <p className="mt-1 text-sm text-red-600">{errors.backup_codes}</p>}
          </div>
        </FormSection>
      </form>
    </Modal>
  );
}
