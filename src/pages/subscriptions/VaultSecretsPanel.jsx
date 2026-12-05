import { useEffect, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import vaultService from '../../services/vaultService';
import { generateTotp } from '../../utils/totp';
import { getErrorMessage } from '../../utils/apiError';
import { formatDate } from '../../utils/formatters';
import BackupCodesCell from './BackupCodesCell';
import { useTranslation } from 'react-i18next';

// Plaintext lives only in component state and is wiped after this long.
const AUTO_HIDE_MS = 60000;

const slug = (s) => String(s || 'credential').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase();

function groupCode(code) {
  if (!code) return '';
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`.trim();
}

const Label = ({ children, right }) => (
  <div className="mb-1.5 flex items-center justify-between gap-2">
    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{children}</p>
    {right}
  </div>
);

const Empty = ({ children }) => <p className="text-sm text-slate-400">{children}</p>;

/**
 * The credential section of the vault detail page, with every control laid
 * out as an explicit button (nothing hover-only): reveal / copy / replace the
 * password, live 2FA code + QR, backup codes (view & mark used, copy unused,
 * download .txt, replace), and notes. One audited reveal call serves all four
 * fields; the plaintext is held in state only and auto-cleared.
 */
export default function VaultSecretsPanel({ item, canEdit, onEdit, onChanged }) {
  const { t } = useTranslation('billing');
  const toast = useToast();
  const [revealed, setRevealed] = useState(null); // { secret, notes, totp, backup_codes }
  const [revealing, setRevealing] = useState(false);
  const [error, setError] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showTotp, setShowTotp] = useState(false);
  const [tick, setTick] = useState(null); // { code, remaining, period }
  const [qrOpen, setQrOpen] = useState(false);
  const hideTimer = useRef(null);
  const totpInterval = useRef(null);
  const qrWrap = useRef(null);

  const stopTotp = () => { clearInterval(totpInterval.current); totpInterval.current = null; };

  const hideAll = () => {
    clearTimeout(hideTimer.current);
    stopTotp();
    setRevealed(null);
    setShowSecret(false);
    setShowNotes(false);
    setShowTotp(false);
    setTick(null);
    setQrOpen(false);
  };

  useEffect(() => () => { clearTimeout(hideTimer.current); stopTotp(); }, []);
  // A different item (or a re-fetch after edit) invalidates anything revealed.
  useEffect(() => { hideAll(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [item?.id, item?.updated_at]);

  const armHide = () => {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(hideAll, AUTO_HIDE_MS);
  };

  const ensure = async () => {
    if (revealed) { armHide(); return revealed; }
    setRevealing(true);
    setError('');
    try {
      const res = await vaultService.reveal(item.id);
      const d = {
        secret: res.data?.secret ?? '',
        notes: res.data?.notes ?? '',
        totp: res.data?.totp ?? '',
        backup_codes: Array.isArray(res.data?.backup_codes) ? res.data.backup_codes : [],
      };
      setRevealed(d);
      armHide();
      return d;
    } catch (err) {
      setError(getErrorMessage(err, { action: 'reveal', entity: 'the credential' }));
      throw err;
    } finally {
      setRevealing(false);
    }
  };

  const copy = async (value, what) => {
    try {
      await navigator.clipboard.writeText(value || '');
      toast.success(t('vaultSecrets.copiedSuffix', { what }));
    } catch {
      toast.error(t('vaultSecrets.couldNotCopy', { what: what.toLowerCase() }));
    }
  };

  // ----- password -----
  const toggleSecret = async () => {
    if (showSecret) { setShowSecret(false); return; }
    try { await ensure(); setShowSecret(true); } catch { /* error shown */ }
  };
  const copySecret = async () => {
    try { const d = await ensure(); await copy(d.secret, t('vaultSecrets.passwordWhat')); } catch { /* error shown */ }
  };

  // ----- 2FA -----
  const refreshTotp = async (seed) => {
    try {
      const t = await generateTotp(seed);
      setTick({ code: t.code, remaining: t.remaining, period: t.period });
    } catch {
      setTick(null);
    }
  };
  const toggleTotp = async () => {
    if (showTotp) { stopTotp(); setShowTotp(false); setTick(null); return; }
    try {
      const d = await ensure();
      if (!d.totp) return;
      await refreshTotp(d.totp);
      stopTotp();
      totpInterval.current = setInterval(() => refreshTotp(d.totp), 1000);
      setShowTotp(true);
    } catch { /* error shown */ }
  };
  const copyTotp = async () => {
    try {
      const d = await ensure();
      const generated = await generateTotp(d.totp);
      await copy(generated.code, t('vaultSecrets.twoFaCodeWhat'));
    } catch { /* error shown */ }
  };
  const openQr = async () => {
    try { await ensure(); setQrOpen(true); } catch { /* error shown */ }
  };
  const downloadQr = () => {
    const canvas = qrWrap.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${slug(item.name)}-2fa.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  // ----- backup codes -----
  const total = item.backup_codes_total ?? 0;
  const used = item.backup_codes_used ?? 0;
  const remaining = Math.max(total - used, 0);
  const lowOnCodes = total > 0 && remaining <= 2;

  const copyUnusedCodes = async () => {
    try {
      const d = await ensure();
      const unused = d.backup_codes.filter((c) => !c.used_at).map((c) => c.code);
      if (!unused.length) { toast.error(t('vaultSecrets.noUnusedCodes')); return; }
      await copy(unused.join('\n'), t('vaultSecrets.backupCodesWhat', { count: unused.length }));
    } catch { /* error shown */ }
  };
  const downloadCodes = async () => {
    try {
      const d = await ensure();
      const lines = [
        t('vaultSecrets.exportTitle', { name: item.name }),
        t('vaultSecrets.exportMeta', { date: new Date().toLocaleString(), remaining, total }),
        '',
        ...d.backup_codes.map((c, i) => `${String(i + 1).padStart(2, ' ')}. ${c.code}${c.used_at ? t('vaultSecrets.exportUsed', { date: formatDate(c.used_at) }) : ''}`),
        '',
        t('vaultSecrets.exportFooter'),
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug(item.name)}-backup-codes.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(t('vaultSecrets.backupCodesDownloaded'));
    } catch { /* error shown */ }
  };

  // ----- notes -----
  const toggleNotes = async () => {
    if (showNotes) { setShowNotes(false); return; }
    try { await ensure(); setShowNotes(true); } catch { /* error shown */ }
  };
  const copyNotes = async () => {
    try { const d = await ensure(); await copy(d.notes, t('vaultSecrets.notesWhat')); } catch { /* error shown */ }
  };

  const editBtn = (field, label) => (canEdit ? (
    <Button variant="secondary" size="sm" onClick={() => onEdit?.(field)}>{label}</Button>
  ) : null);

  const anyRevealed = Boolean(revealed);
  const busy = revealing;

  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('vaultSecrets.credentials')}</h3>
        {anyRevealed && (
          <button type="button" onClick={hideAll} className="text-xs font-medium text-slate-500 hover:text-slate-700">
            {t('vaultSecrets.hideEverything')}
          </button>
        )}
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Password */}
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
          <Label>{t('vaultSecrets.passwordSecret')}</Label>
          {item.has_secret ? (
            <>
              <p className="mb-2 min-h-[1.5rem] break-all font-mono text-sm text-slate-800">
                {showSecret && revealed ? (revealed.secret || '—') : '••••••••••••'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Button variant="secondary" size="sm" onClick={toggleSecret} disabled={busy}>{showSecret ? t('vaultSecrets.hide') : t('vaultSecrets.show')}</Button>
                <Button variant="secondary" size="sm" onClick={copySecret} disabled={busy}>{t('vaultSecrets.copy')}</Button>
                {editBtn('secret', t('vaultSecrets.replace'))}
              </div>
            </>
          ) : (
            <>
              <Empty>{t('vaultSecrets.noPassword')}</Empty>
              <div className="mt-2">{editBtn('secret', t('vaultSecrets.addPassword'))}</div>
            </>
          )}
        </div>

        {/* 2FA */}
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
          <Label>{t('vaultSecrets.authenticator')}</Label>
          {item.has_totp ? (
            <>
              {showTotp && tick ? (
                <div className="mb-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-xl tabular-nums tracking-widest text-slate-900">{groupCode(tick.code)}</span>
                    <span className="text-xs tabular-nums text-slate-400">{tick.remaining}s</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${tick.remaining <= 5 ? 'bg-amber-500' : 'bg-primary-500'}`}
                      style={{ width: `${Math.max(0, Math.min(100, (tick.remaining / (tick.period || 30)) * 100))}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="mb-2 min-h-[1.5rem] font-mono text-sm text-slate-800">••• •••</p>
              )}
              <div className="flex flex-wrap gap-1.5">
                <Button variant="secondary" size="sm" onClick={toggleTotp} disabled={busy}>{showTotp ? t('vaultSecrets.hideCode') : t('vaultSecrets.showCode')}</Button>
                <Button variant="secondary" size="sm" onClick={copyTotp} disabled={busy}>{t('vaultSecrets.copyCode')}</Button>
                <Button variant="secondary" size="sm" onClick={openQr} disabled={busy}>{t('vaultSecrets.showQr')}</Button>
                {editBtn('totp', t('vaultSecrets.replace'))}
              </div>
            </>
          ) : (
            <>
              <Empty>{t('vaultSecrets.noAuthenticator')}</Empty>
              <div className="mt-2">{editBtn('totp', t('vaultSecrets.addAuthenticator'))}</div>
            </>
          )}
        </div>

        {/* Backup codes */}
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
          <Label right={item.has_backup_codes ? (
            <span className={`text-[11px] tabular-nums ${lowOnCodes ? 'font-medium text-amber-600' : 'text-slate-400'}`}>
              {t('vaultSecrets.remainingOf', { remaining, total })}
            </span>
          ) : null}>
            {t('vaultSecrets.backupCodes')}
          </Label>
          {item.has_backup_codes ? (
            <>
              <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full ${lowOnCodes ? 'bg-amber-500' : 'bg-primary-500'}`}
                  style={{ width: `${total ? (remaining / total) * 100 : 0}%` }}
                />
              </div>
              {lowOnCodes && (
                <p className="mb-2 text-xs text-amber-600">{t('vaultSecrets.runningLow')}</p>
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2 py-1">
                  <BackupCodesCell item={item} onChanged={onChanged} />
                </span>
                <Button variant="secondary" size="sm" onClick={copyUnusedCodes} disabled={busy}>{t('vaultSecrets.copyUnused')}</Button>
                <Button variant="secondary" size="sm" onClick={downloadCodes} disabled={busy}>{t('vaultSecrets.downloadTxt')}</Button>
                {editBtn('backup_codes', t('vaultSecrets.replaceCodes'))}
              </div>
            </>
          ) : (
            <>
              <Empty>{t('vaultSecrets.noBackupCodes')}</Empty>
              <div className="mt-2">{editBtn('backup_codes', t('vaultSecrets.addBackupCodes'))}</div>
            </>
          )}
        </div>

        {/* Notes */}
        <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
          <Label>{t('vaultSecrets.notes')}</Label>
          {item.has_notes ? (
            <>
              {showNotes && revealed ? (
                <p className="mb-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700">
                  {revealed.notes || '—'}
                </p>
              ) : (
                <p className="mb-2 min-h-[1.5rem] text-sm text-slate-400">{t('vaultSecrets.encryptedOnDemand')}</p>
              )}
              <div className="flex flex-wrap gap-1.5">
                <Button variant="secondary" size="sm" onClick={toggleNotes} disabled={busy}>{showNotes ? t('vaultSecrets.hide') : t('vaultSecrets.show')}</Button>
                <Button variant="secondary" size="sm" onClick={copyNotes} disabled={busy}>{t('vaultSecrets.copy')}</Button>
                {editBtn('notes', t('vaultSecrets.editNotes'))}
              </div>
            </>
          ) : (
            <>
              <Empty>{t('vaultSecrets.noNotes')}</Empty>
              <div className="mt-2">{editBtn('notes', t('vaultSecrets.addNotes'))}</div>
            </>
          )}
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-400">
        {t('vaultSecrets.auditNote')}
        {canEdit ? '.' : t('vaultSecrets.auditNoteViewOnly')}
      </p>

      <Modal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        title={t('vaultSecrets.authenticatorQr')}
        size="sm"
        placement="center"
        footer={
          <>
            <Button variant="secondary" onClick={() => setQrOpen(false)}>{t('common:actions.close')}</Button>
            <Button onClick={downloadQr}>{t('vaultSecrets.downloadPng')}</Button>
          </>
        }
      >
        <div className="flex flex-col items-center gap-3 py-2">
          <div ref={qrWrap} className="rounded-lg border border-slate-200 bg-white p-3">
            {revealed?.totp ? <QRCodeCanvas value={revealed.totp} size={200} /> : null}
          </div>
          <p className="text-center text-xs text-slate-400">
            {t('vaultSecrets.scanHint', { name: item.name })}
          </p>
          {revealed?.totp && (
            <Button variant="secondary" size="sm" onClick={() => copy(revealed.totp, t('vaultSecrets.setupLink'))}>{t('vaultSecrets.copySetupLink')}</Button>
          )}
        </div>
      </Modal>
    </div>
  );
}
