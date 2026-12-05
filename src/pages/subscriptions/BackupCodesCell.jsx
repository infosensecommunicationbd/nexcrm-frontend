import { useEffect, useRef, useState } from 'react';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import vaultService from '../../services/vaultService';
import { getErrorMessage } from '../../utils/apiError';
import { formatDate } from '../../utils/formatters';
import { useTranslation } from 'react-i18next';

/**
 * Table-cell / detail control for an item's 2FA backup (recovery) codes — the
 * sibling of PasswordCell + TotpCell. The codes are encrypted at rest and only
 * fetched via an on-demand, audited server reveal; they live in component state
 * and are cleared on close/unmount (never logged, never in list state).
 *
 * Using a code never deletes it: "Mark used" stamps the date and strikes it
 * through (with a small cross) while keeping the code visible; "Restore" undoes
 * it. Counts (`backup_codes_total` / `_used`) come from the item metadata, so the
 * at-a-glance status shows without revealing anything.
 */
export default function BackupCodesCell({ item, onChanged }) {
  const { t } = useTranslation('billing');
  const [open, setOpen] = useState(false);
  const [codes, setCodes] = useState(null); // [{ code, used_at }] | null (not revealed)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null); // index currently toggling
  const [copied, setCopied] = useState(null); // index just copied
  const copyTimer = useRef(null);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  if (!item?.has_backup_codes) return <span className="text-slate-300">—</span>;

  const total = item.backup_codes_total ?? 0;
  const usedCount = item.backup_codes_used ?? 0;
  const remaining = Math.max(total - usedCount, 0);
  const lowOnCodes = total > 0 && remaining <= 2;

  const reveal = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await vaultService.reveal(item.id);
      setCodes(Array.isArray(res.data?.backup_codes) ? res.data.backup_codes : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'the backup codes' }));
    } finally {
      setLoading(false);
    }
  };

  const openModal = () => { setOpen(true); reveal(); };
  const closeModal = () => { setOpen(false); setCodes(null); setError(''); setPending(null); setCopied(null); };

  const toggle = async (index, used) => {
    if (pending !== null) return;
    setPending(index);
    try {
      const res = await vaultService.toggleBackupCode(item.id, { index, code: codes[index]?.code, used });
      if (Array.isArray(res.data?.backup_codes)) setCodes(res.data.backup_codes);
      onChanged?.();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'update', entity: 'the backup code' }));
    } finally {
      setPending(null);
    }
  };

  const copyCode = async (index, value) => {
    try {
      await navigator.clipboard.writeText(value || '');
      clearTimeout(copyTimer.current);
      setCopied(index);
      copyTimer.current = setTimeout(() => setCopied(null), 1200);
    } catch { /* ignore */ }
  };

  const copyUnused = async () => {
    const unused = (codes || []).filter((c) => !c.used_at).map((c) => c.code).join('\n');
    if (!unused) return;
    try { await navigator.clipboard.writeText(unused); } catch { /* ignore */ }
  };

  return (
    <span className="relative inline-flex min-w-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={openModal}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-600 hover:text-primary-700"
      >
        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z" />
        </svg>
        {t('vaultCells.viewCodes')}
      </button>
      <span className={`text-[11px] tabular-nums ${lowOnCodes ? 'font-medium text-amber-600' : 'text-slate-400'}`}>
        {remaining}/{total}
      </span>

      <Modal
        isOpen={open}
        onClose={closeModal}
        title={t('vaultCells.backupCodes')}
        size="md"
        placement="center"
        footer={<Button variant="secondary" onClick={closeModal}>{t('common:actions.close')}</Button>}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              {t('vaultCells.remainingLine', { remaining, total })}
              {usedCount > 0 && <span className="text-slate-400">{t('vaultCells.usedSuffix', { count: usedCount })}</span>}
              <span className="ms-1 text-slate-400">{t('vaultCells.forItem', { name: item.name })}</span>
            </p>
            {codes?.some((c) => !c.used_at) && (
              <button type="button" onClick={copyUnused} className="shrink-0 text-xs font-medium text-primary-600 hover:text-primary-700">
                {t('vaultCells.copyUnused')}
              </button>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          )}

          {loading ? (
            <p className="py-6 text-center text-sm text-slate-400">{t('vaultCells.decrypting')}</p>
          ) : codes && codes.length > 0 ? (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {codes.map((c, i) => {
                const used = Boolean(c.used_at);
                return (
                  <li key={i} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-5 shrink-0 text-end text-[11px] tabular-nums text-slate-300">{i + 1}</span>
                      <span className={`truncate font-mono text-sm tracking-wide ${used ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                        {c.code}
                      </span>
                      {used && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.4} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                          </svg>
                          {t('vaultCells.usedBadge', { date: formatDate(c.used_at) })}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyCode(i, c.code)}
                        className="text-[11px] font-medium text-slate-400 hover:text-slate-600"
                        title={t('vaultCells.copyCode')}
                      >
                        {copied === i ? t('vaultCells.copiedBang') : t('vaultCells.copy')}
                      </button>
                      {used ? (
                        <button
                          type="button"
                          disabled={pending !== null}
                          onClick={() => toggle(i, false)}
                          className="text-xs font-medium text-primary-600 hover:text-primary-700 disabled:opacity-50"
                        >
                          {t('vaultCells.restore')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={pending !== null}
                          onClick={() => toggle(i, true)}
                          className="text-xs font-medium text-slate-500 hover:text-red-600 disabled:opacity-50"
                        >
                          {t('vaultCells.markUsed')}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            !error && <p className="py-6 text-center text-sm text-slate-400">{t('vaultCells.noBackupCodes')}</p>
          )}

          <p className="text-xs text-slate-400">
            {t('vaultCells.codesFooter')}
          </p>
        </div>
      </Modal>
    </span>
  );
}
