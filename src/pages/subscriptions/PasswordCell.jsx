import { useEffect, useRef, useState } from 'react';
import vaultService from '../../services/vaultService';
import HoverQuickActions from '../../components/table/HoverQuickActions';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';

const AUTO_HIDE_MS = 20000;

/**
 * Table-cell credential control. Uses the same HoverQuickActions buttons as the
 * other cells (so the Copy button matches the Username one). Show/Copy each
 * trigger an on-demand, audited server reveal; the plaintext auto-clears after
 * 20s and is never persisted in list state.
 */
export default function PasswordCell({ itemId, hasSecret }) {
  const { t } = useTranslation('billing');
  const [data, setData] = useState(null); // { secret, notes }
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!hasSecret) return <span className="text-slate-300">—</span>;

  const clear = () => {
    clearTimeout(timer.current);
    setData(null);
    setVisible(false);
  };

  const ensure = async () => {
    if (data) return data;
    setError('');
    try {
      const res = await vaultService.reveal(itemId);
      const d = { secret: res.data?.secret ?? '', notes: res.data?.notes ?? '' };
      setData(d);
      clearTimeout(timer.current);
      timer.current = setTimeout(clear, AUTO_HIDE_MS);
      return d;
    } catch (err) {
      setError(getErrorMessage(err, { action: 'reveal', entity: 'the password' }));
      throw err;
    }
  };

  const onShow = async () => {
    try {
      if (visible) { setVisible(false); }
      else { await ensure(); setVisible(true); }
    } catch { /* message shown below */ }
    return false; // not a copy → no "Copied!" feedback
  };

  const onCopy = async () => {
    try {
      const d = await ensure();
      await navigator.clipboard.writeText(d.secret || '');
      return true; // show "Copied!"
    } catch {
      return false;
    }
  };

  const actions = [
    { key: 'show', icon: visible ? 'eyeOff' : 'eye', label: visible ? t('vaultCells.hide') : t('vaultCells.show'), onClick: onShow },
    { key: 'copy', icon: 'copy', label: t('vaultCells.copyPassword'), onClick: onCopy },
  ];

  return (
    <span className="relative flex min-w-0 max-w-full flex-col gap-0.5" onClick={(e) => e.stopPropagation()}>
      <span className="flex min-w-0 max-w-full items-center gap-2">
        <span className="font-mono text-sm text-slate-700">{visible && data ? (data.secret || '—') : '••••••••'}</span>
        <HoverQuickActions actions={actions} />
      </span>
      {error ? <span className="text-[11px] text-red-500">{error}</span> : null}
    </span>
  );
}
