import { useCallback, useEffect, useState } from 'react';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import Toggle from '../../../components/ui/Toggle';
import KebabMenu from '../../../components/ui/KebabMenu';
import LoadingState from '../../../components/ui/LoadingState';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { IdCardFront, IdCardBack, printIdCard } from '../../../components/hr/EmployeeIdCard';
import hrService from '../../../services/hrService';
import { getErrorMessage } from '../../../utils/apiError';
import { formatDate, formatDateTime } from '../../../utils/formatters';
import { useToast } from '../../../components/ui/Toast';
import { useTranslation } from 'react-i18next';

const REVOKE_REASON_KEYS = { lost: 'idCardModal.revokeReasons.lost', stolen: 'idCardModal.revokeReasons.stolen', damaged: 'idCardModal.revokeReasons.damaged', separation: 'idCardModal.revokeReasons.leftCompany', other: 'idCardModal.revokeReasons.other' };

/** Toggle with a visible caption (the shared Toggle only exposes its label to assistive tech). */
function Switch({ checked, onChange, label }) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <Toggle checked={checked} onChange={onChange} label={label} />
      <span>{label}</span>
    </label>
  );
}

const STATUS_PILL = {
  active: 'bg-green-50 text-green-700 border-green-200',
  expired: 'bg-amber-50 text-amber-700 border-amber-200',
  revoked: 'bg-rose-50 text-rose-700 border-rose-200',
};

const isoDate = (d) => d.toISOString().slice(0, 10);
const plusYears = (years) => { const d = new Date(); d.setFullYear(d.getFullYear() + Number(years || 3)); return isoDate(d); };

/**
 * Employee ID card (HR side): the preview (front + back, driven by the server
 * card model) plus the badge program around it — Issue / Reissue with an expiry,
 * Revoke with a reason, card history, three PDF formats (CR80, PVC with bleed,
 * US Letter print sheet), browser print, and the org-wide ID card settings.
 */
export default function EmployeeIdCardModal({ isOpen, onClose, employee, onSaved }) {
  const { t } = useTranslation('hr');
  const toast = useToast();
  const REVOKE_REASONS = Object.entries(REVOKE_REASON_KEYS).map(([value, key]) => ({ value, label: t(key) }));
  const [confirm, ConfirmDialogEl] = useConfirm();

  const [loading, setLoading] = useState(true);
  const [m, setM] = useState(null);
  const [panel, setPanel] = useState(null); // 'issue' | 'revoke' | 'settings' | 'history'
  const [busy, setBusy] = useState(false);

  const [expiresAt, setExpiresAt] = useState('');
  const [noExpiry, setNoExpiry] = useState(false);
  const [reason, setReason] = useState('lost');
  const [settings, setSettings] = useState(null);
  const [history, setHistory] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrService.getIdCardCurrent(employee.id);
      setM(res.data);
      setSettings(res.data?.settings || null);
      setExpiresAt(plusYears(res.data?.settings?.validity_years));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: t('idCardModal.theCard') }));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee?.id]);

  useEffect(() => {
    if (isOpen && employee?.id) {
      setPanel(null);
      setHistory(null);
      load();
    }
  }, [isOpen, employee?.id, load]);

  if (!employee) return null;

  const card = m?.card;
  const warnings = m?.warnings || [];
  const missingPhoto = warnings.includes('no_photo_required');
  const fmt = (f) => (f === 'sheet' ? 'print-sheet' : f === 'pvc' ? 'pvc-bleed' : 'card');
  const fileName = (f) => `id-card-${employee.employee_id}${card ? `-${card.serial}` : ''}-${fmt(f)}.pdf`;

  const issue = async () => {
    if (card) {
      const ok = await confirm({
        title: t('idCardModal.reissueTitle'),
        message: t('idCardModal.reissueMessageFull', { serial: card.serial }),
        confirmLabel: t('idCardModal.reissue'),
        variant: 'danger',
        requireText: false,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const res = await hrService.issueIdCard(employee.id, { expires_at: noExpiry ? null : expiresAt || null, no_expiry: noExpiry });
      setM(res.data);
      setPanel(null);
      setHistory(null);
      toast.success(res.message || t('idCardModal.issuedToast'));
      onSaved?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: t('idCardModal.theCard'), fallback: t('idCardModal.issueFailed') }));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    const ok = await confirm({
      title: t('idCardModal.revokeTitle'),
      message: t('idCardModal.revokeMessageFull', { serial: card.serial }),
      confirmLabel: t('invite.revoke'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await hrService.revokeIdCard(employee.id, card.id, { reason });
      setM(res.data);
      setPanel(null);
      setHistory(null);
      toast.success(res.message || t('idCardModal.revokedToast'));
      onSaved?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: t('idCardModal.theCard'), fallback: t('idCardModal.revokeFailed') }));
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async () => {
    setBusy(true);
    try {
      const res = await hrService.updateIdCardSettings(settings);
      setSettings(res.data);
      toast.success(res.message || t('idCardModal.settingsUpdated'));
      await load();
      setPanel(null);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: t('idCardModal.settingsTitle') }));
    } finally {
      setBusy(false);
    }
  };

  const openHistory = async () => {
    setPanel('history');
    if (history) return;
    try {
      const res = await hrService.getIdCardHistory(employee.id);
      setHistory(res.data?.items || []);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: t('idCardModal.historyTitle') }));
    }
  };

  const handlePrint = () => {
    if (!printIdCard(m)) toast.error(t('idCardModal.popupBlocked'));
  };

  const footer = (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={handlePrint} disabled={!m}>{t('idCardModal.print')}</Button>
        <Button variant="secondary" onClick={() => hrService.downloadEmployeeIdCardPdf(employee.id, fileName('card'), 'card')} disabled={!m}>{t('idCardModal.downloadPdf')}</Button>
        <KebabMenu
          label={t('idCardModal.moreOptions')}
          items={[
            { label: t('idCardModal.pvcOption'), onClick: () => hrService.downloadEmployeeIdCardPdf(employee.id, fileName('pvc'), 'pvc') },
            { label: t('idCardModal.letterOption'), onClick: () => hrService.downloadEmployeeIdCardPdf(employee.id, fileName('sheet'), 'sheet') },
            { label: t('idCardModal.cardHistory'), onClick: openHistory },
            { label: t('idCardModal.settingsTitle'), onClick: () => setPanel('settings') },
          ]}
        />
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onClose}>{t('common:actions.close')}</Button>
        <Button onClick={() => setPanel(panel === 'issue' ? null : 'issue')} disabled={!m || busy}>
          {card ? t('idCardModal.reissueCard') : t('idCardModal.issueCard')}
        </Button>
      </div>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('idCardModal.title')} size="xl" footer={footer}>
      {loading || !m ? (
        <LoadingState message={t('common:actions.loading')} className="py-12" spinnerClassName="h-8 w-8" />
      ) : (
        <div className="space-y-4">
          {/* Status strip */}
          {card ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_PILL[card.status] || STATUS_PILL.active}`}>{card.status}</span>
                <span className="font-semibold text-slate-800">{t('idCardModal.cardLine', { serial: card.serial })}</span>
                <span className="text-slate-500">{t('idCardModal.issuedLine', { date: formatDate(card.issued_at) })}{card.issued_by_name ? ` ${t('idCardModal.issuedBy', { name: card.issued_by_name })}` : ''}</span>
                <span className="text-slate-500">· {card.expires_at ? t('idCardModal.expires', { date: formatDate(card.expires_at) }) : t('idCardModal.noExpiry')}</span>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setPanel(panel === 'revoke' ? null : 'revoke')} disabled={busy}>{t('idCardModal.revokeAction')}</Button>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
              {t('idCardModal.noCardYet')} <b>{t('idCardModal.issueCard')}</b> {t('idCardModal.issueExplainer')}
            </div>
          )}

          {missingPhoto ? (
            <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {t('idCardModal.noPhoto')}
            </div>
          ) : null}
          {warnings.includes('no_hr_signature') ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
              {t('idCardModal.noHrSignature')}
            </div>
          ) : null}

          {/* Previews */}
          <div className="flex flex-wrap items-start justify-center gap-4">
            <div className="text-center">
              <p className="mb-1.5 text-xs font-medium text-slate-500">{t('idCardModal.front')}</p>
              <IdCardFront m={m} />
            </div>
            <div className="text-center">
              <p className="mb-1.5 text-xs font-medium text-slate-500">{t('idCardModal.back')}</p>
              <IdCardBack m={m} />
            </div>
          </div>

          {/* Issue / Reissue */}
          {panel === 'issue' ? (
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-800">{card ? t('idCardModal.reissueCardTitle') : t('idCardModal.issueCardTitle')}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                {card ? `${t('idCardModal.currentWillBeRevoked', { serial: card.serial })} ` : ''}
                {t('idCardModal.issuePanelNote')}
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input label={t('idCardModal.expiresOn')} type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} disabled={noExpiry} />
                <div className="flex items-end pb-1">
                  <Switch checked={noExpiry} onChange={setNoExpiry} label={t('idCardModal.noExpiryDate')} />
                </div>
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setPanel(null)} disabled={busy}>{t('common:actions.cancel')}</Button>
                <Button size="sm" onClick={issue} disabled={busy || missingPhoto}>{busy ? t('idCardModal.issuing') : card ? t('idCardModal.reissueCard') : t('idCardModal.issueCard')}</Button>
              </div>
            </div>
          ) : null}

          {/* Revoke */}
          {panel === 'revoke' && card ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-4">
              <p className="text-sm font-semibold text-slate-800">{t('idCardModal.revokeCardSerial', { serial: card.serial })}</p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select label={t('idCardModal.reason')} options={REVOKE_REASONS} value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setPanel(null)} disabled={busy}>{t('common:actions.cancel')}</Button>
                <Button variant="danger" size="sm" onClick={revoke} disabled={busy}>{busy ? t('idCardModal.revoking') : t('idCardModal.revokeCard')}</Button>
              </div>
            </div>
          ) : null}

          {/* Settings */}
          {panel === 'settings' && settings ? (
            <div className="rounded-lg border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-800">{t('idCardModal.settingsTitle')}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t('idCardModal.settingsHint')}</p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input label={t('idCardModal.defaultValidity')} type="number" min={1} max={10} value={settings.validity_years} onChange={(e) => setSettings({ ...settings, validity_years: Number(e.target.value) })} />
                <div>
                  <Input label={t('idCardModal.primaryColor')} value={settings.accent_color || ''} onChange={(e) => setSettings({ ...settings, accent_color: e.target.value })} placeholder="#0f1b4c" />
                  <input type="color" aria-label={t('idCardModal.pickPrimaryColor')} className="mt-1 h-7 w-12 cursor-pointer rounded border border-slate-200" value={/^#[0-9a-fA-F]{6}$/.test(settings.accent_color || '') ? settings.accent_color : '#0f1b4c'} onChange={(e) => setSettings({ ...settings, accent_color: e.target.value })} />
                </div>
                <div>
                  <Input label={t('idCardModal.secondaryColor')} value={settings.secondary_color || ''} onChange={(e) => setSettings({ ...settings, secondary_color: e.target.value })} placeholder="#1d7ad8" />
                  <input type="color" aria-label={t('idCardModal.pickSecondaryColor')} className="mt-1 h-7 w-12 cursor-pointer rounded border border-slate-200" value={/^#[0-9a-fA-F]{6}$/.test(settings.secondary_color || '') ? settings.secondary_color : '#1d7ad8'} onChange={(e) => setSettings({ ...settings, secondary_color: e.target.value })} />
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Switch checked={!!settings.require_photo} onChange={(v) => setSettings({ ...settings, require_photo: v })} label={t('idCardModal.requirePhoto')} />
                <Switch checked={!!settings.public_verify} onChange={(v) => setSettings({ ...settings, public_verify: v })} label={t('idCardModal.publicQr')} />
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setPanel(null)} disabled={busy}>{t('common:actions.cancel')}</Button>
                <Button size="sm" onClick={saveSettings} disabled={busy}>{busy ? t('common:actions.saving') : t('idCardModal.saveSettings')}</Button>
              </div>
            </div>
          ) : null}

          {/* History */}
          {panel === 'history' ? (
            <div className="rounded-lg border border-slate-200 p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-800">{t('idCardModal.cardHistory')}</p>
                <button type="button" className="text-xs text-slate-500 hover:text-slate-700" onClick={() => setPanel(null)}>{t('idCardModal.hide')}</button>
              </div>
              {!history ? (
                <LoadingState message={t('common:actions.loading')} className="py-6" spinnerClassName="h-5 w-5" />
              ) : history.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">{t('idCardModal.noCardsIssued')}</p>
              ) : (
                <div className="mt-2 divide-y divide-slate-100 text-xs">
                  {history.map((h) => (
                    <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${STATUS_PILL[h.status] || ''}`}>{h.status}</span>
                        <span className="font-semibold text-slate-800">{h.serial}</span>
                      </div>
                      <div className="text-slate-500">
                        {t('idCardModal.issuedWord', { date: formatDate(h.issued_at) })}{h.issued_by_name ? ` ${t('idCardModal.issuedBy', { name: h.issued_by_name })}` : ''} · {h.expires_at ? t('idCardModal.expiresLower', { date: formatDate(h.expires_at) }) : t('idCardModal.noExpiry')}
                        {h.revoked_at ? t('idCardModal.revokedLine', { date: formatDateTime(h.revoked_at), reason: h.revoke_reason ? t(REVOKE_REASON_KEYS[h.revoke_reason] || 'idCardModal.revokeReasons.other') : t('idCardModal.revokeReasons.other') }) + (h.revoked_by_name ? `, ${h.revoked_by_name}` : '') : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          <p className="text-center text-xs text-slate-400">
            {t('idCardModal.printHint')} <b>{t('idCardModal.moreOptions')}</b> {t('idCardModal.moreHint')}
          </p>
        </div>
      )}
      <ConfirmDialogEl />
    </Modal>
  );
}
