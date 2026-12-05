import { useState } from 'react';
import { Button } from '../index';
import Checkbox from '../ui/Checkbox';
import { useToast } from '../ui/Toast';
import { useTranslation } from 'react-i18next';

/**
 * Backup-codes step, shared by the enable wizard's final step and the
 * "regenerate backup codes" flow. Shows the one-time codes with copy /
 * download / print, then requires the user to confirm they saved them
 * before the Done button unlocks.
 *
 * Props:
 *  - codes:     string[] of one-time recovery codes
 *  - onDone:    called when the user confirms + clicks Done
 *  - doneLabel: Done button label (default "Done")
 *  - header:    optional node rendered above the panel (e.g. a step indicator)
 */
export default function BackupCodesPanel({ codes = [], onDone, doneLabel, header = null }) {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const toast = useToast();
  const resolvedDoneLabel = doneLabel ?? tc('actions.done');
  const [saved, setSaved] = useState(false);

  const copyCodes = () => {
    navigator.clipboard?.writeText(codes.join('\n'));
    toast.success(t('enrollment.backupCodesCopied'));
  };
  const downloadCodes = () => {
    const blob = new Blob([`${t('enrollment.backupCodesFileHeader')}\n\n${codes.join('\n')}\n`], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexcrm-backup-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };
  const printCodes = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<pre style="font:16px/1.8 monospace;padding:24px">${t('enrollment.backupCodesFileHeader')}\n\n${codes.join('\n')}\n</pre>`);
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <div className="space-y-4">
      {header}
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        {t('enrollment.backupWarning')}
        <span className="font-semibold">{t('enrollment.backupWarningBold')}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-4 font-mono text-sm text-slate-800">
        {codes.map((c) => (
          <span key={c} className="text-center tracking-wider">{c}</span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={copyCodes}>{tc('actions.copy')}</Button>
        <Button variant="secondary" size="sm" onClick={downloadCodes}>{tc('actions.download')}</Button>
        <Button variant="secondary" size="sm" onClick={printCodes}>{t('enrollment.print')}</Button>
      </div>
      <div className="flex items-center gap-2 text-sm text-slate-700">
        <Checkbox checked={saved} onChange={(e) => setSaved(e.target.checked)} aria-label={t('enrollment.savedCheckboxAria')} />
        <span className="cursor-pointer" onClick={() => setSaved((v) => !v)}>{t('enrollment.savedConfirm')}</span>
      </div>
      <div className="flex justify-end">
        <Button onClick={onDone} disabled={!saved}>{resolvedDoneLabel}</Button>
      </div>
    </div>
  );
}
