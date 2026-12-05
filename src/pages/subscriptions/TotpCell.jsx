import { useEffect, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import HoverQuickActions from '../../components/table/HoverQuickActions';
import vaultService from '../../services/vaultService';
import { generateTotp } from '../../utils/totp';
import { useTranslation } from 'react-i18next';

const AUTO_HIDE_MS = 30000;

/** Pretty-print a code as grouped triples ("123456" -> "123 456"). */
function groupCode(code) {
  if (!code) return '';
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`.trim();
}

/**
 * Table-cell authenticator (2FA) control — the TOTP twin of PasswordCell.
 * Reveal is an on-demand, audited server reveal of the encrypted otpauth seed;
 * the live rotating code is computed locally and the seed lives only in
 * component state (never logged, auto-cleared after inactivity / unmount).
 */
export default function TotpCell({ item }) {
  const { t } = useTranslation('billing');
  const [uri, setUri] = useState(null); // the revealed otpauth:// seed (local only)
  const [tick, setTick] = useState(null); // { code, remaining, period }
  const [visible, setVisible] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const interval = useRef(null);
  const hideTimer = useRef(null);
  const qrCanvasWrap = useRef(null);

  const stop = () => {
    clearInterval(interval.current);
    clearTimeout(hideTimer.current);
    interval.current = null;
    hideTimer.current = null;
  };

  const clear = () => {
    stop();
    setUri(null);
    setTick(null);
    setVisible(false);
  };

  useEffect(() => () => { stop(); }, []);

  if (!item?.has_totp) return <span className="text-slate-300">—</span>;

  const refresh = async (seed) => {
    try {
      const t = await generateTotp(seed);
      setTick({ code: t.code, remaining: t.remaining, period: t.period });
    } catch {
      setTick(null);
    }
  };

  const ensure = async () => {
    if (uri) return uri;
    const res = await vaultService.reveal(item.id);
    const seed = res.data?.totp ?? '';
    setUri(seed);
    return seed;
  };

  const start = (seed) => {
    refresh(seed);
    clearInterval(interval.current);
    interval.current = setInterval(() => refresh(seed), 1000);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(clear, AUTO_HIDE_MS);
  };

  const onShow = async () => {
    if (visible) { clear(); return; }
    try {
      const seed = await ensure();
      if (!seed) return;
      start(seed);
      setVisible(true);
    } catch { /* ignore */ }
  };

  const onCopy = async () => {
    try {
      const seed = await ensure();
      const t = await generateTotp(seed);
      await navigator.clipboard.writeText(t.code || '');
      return true; // show "Copied!"
    } catch {
      return false;
    }
  };

  const onViewQr = async () => {
    try {
      await ensure();
      setQrOpen(true);
    } catch { /* ignore */ }
    return false; // not a copy → no "Copied!" feedback
  };

  const downloadQr = () => {
    const canvas = qrCanvasWrap.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${(item.name || '2fa').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-2fa.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <span className="relative flex min-w-0 max-w-full items-center gap-2" onClick={(e) => e.stopPropagation()}>
      {visible && tick ? (
        <>
          <span className="font-mono text-sm tabular-nums tracking-wide text-slate-800">{groupCode(tick.code)}</span>
          <span className="text-xs tabular-nums text-slate-400">{tick.remaining}s</span>
          <HoverQuickActions
            actions={[
              { key: 'copy', icon: 'copy', label: t('vaultCells.copy2faCode'), onClick: onCopy },
              { key: 'qr', icon: 'qr', label: t('vaultCells.viewQr'), onClick: onViewQr },
              { key: 'hide', icon: 'eyeOff', label: t('vaultCells.hide'), onClick: onShow },
            ]}
          />
        </>
      ) : (
        <button
          type="button"
          onClick={onShow}
          className="text-xs font-medium text-primary-600 hover:text-primary-700"
        >
          {t('vaultCells.show2fa')}
        </button>
      )}

      <Modal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        title={t('vaultCells.authenticatorQr')}
        size="sm"
        placement="center"
        footer={
          <>
            <Button variant="secondary" onClick={() => setQrOpen(false)}>{t('common:actions.close')}</Button>
            <Button onClick={downloadQr}>{t('vaultCells.downloadPng')}</Button>
          </>
        }
      >
        <div className="flex flex-col items-center gap-3 py-2">
          <div ref={qrCanvasWrap} className="rounded-lg border border-slate-200 bg-white p-3">
            {uri ? <QRCodeCanvas value={uri} size={200} /> : null}
          </div>
          <p className="text-center text-xs text-slate-400">
            {t('vaultCells.scanHint', { name: item.name })}
          </p>
        </div>
      </Modal>
    </span>
  );
}
