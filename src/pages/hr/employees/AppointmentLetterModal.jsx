import { useCallback, useEffect, useState } from 'react';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import RichTextEditor from '../../../components/ui/RichTextEditor';
import SignatureInput from '../../../components/ui/SignatureInput';
import LoadingState from '../../../components/ui/LoadingState';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import hrService from '../../../services/hrService';
import { getErrorMessage } from '../../../utils/apiError';
import { sanitizeHtml } from '../../../utils/sanitizeHtml';
import { formatDateTime } from '../../../utils/formatters';
import { useToast } from '../../../components/ui/Toast';
import { useTranslation } from 'react-i18next';

/**
 * Appointment letter (HR side). HR generates a draft (auto-filled template),
 * can edit its wording, then collects both signatures — in person on this
 * device (draw or upload), or remotely by sending the employee a signature
 * request (email + in-app + push → the employee's My Appointment Letter page).
 * Once both sign, the letter auto-finalizes into a PDF saved to Documents.
 *
 * Editing always clears captured signatures (the text they signed changed);
 * editing a completed letter creates a new draft and keeps the old PDF.
 */
export default function AppointmentLetterModal({ isOpen, onClose, employee, hrSignerName, onFinalized }) {
  const { t } = useTranslation('hr');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [loading, setLoading] = useState(true);
  const [letter, setLetter] = useState(null);
  const [busy, setBusy] = useState(false);
  const [signingParty, setSigningParty] = useState(null);
  const [requesting, setRequesting] = useState(false);

  const [editing, setEditing] = useState(false);
  const [draftHtml, setDraftHtml] = useState('');
  const [saving, setSaving] = useState(false);

  const [empSig, setEmpSig] = useState('');
  const [empName, setEmpName] = useState('');
  const [hrSig, setHrSig] = useState('');
  const [hrName, setHrName] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrService.getAppointmentLetter(employee.id);
      setLetter(res.data || null);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: t('appointmentLetter.theLetter') }));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee.id]);

  useEffect(() => {
    if (isOpen) {
      load();
      setEmpName(employee.name || '');
      setHrName(hrSignerName || '');
      setEmpSig('');
      setHrSig('');
      setEditing(false);
    }
  }, [isOpen, load, employee.name, hrSignerName]);

  const generate = async (force = false) => {
    if (force) {
      const ok = await confirm({
        title: t('appointmentLetter.generateNew'),
        message: t('appointmentLetter.generateNewMessage'),
        confirmLabel: t('appointmentLetter.generateNewButton'),
        variant: 'info',
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const res = await hrService.generateAppointmentLetter(employee.id, force);
      setLetter(res.data);
      setEmpSig('');
      setHrSig('');
      setEditing(false);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'create', entity: 'appointment letter', fallback: t('appointmentLetter.generateFailed') }));
    } finally {
      setBusy(false);
    }
  };

  const startEdit = async () => {
    const hasSignatures = letter?.hr?.signed || letter?.employee?.signed;
    if (letter?.is_completed) {
      const ok = await confirm({
        title: t('appointmentLetter.editSignedTitle'),
        message: t('appointmentLetter.editSignedMessage'),
        confirmLabel: t('appointmentLetter.editAsNewDraft'),
        variant: 'info',
      });
      if (!ok) return;
    } else if (hasSignatures) {
      const ok = await confirm({
        title: t('appointmentLetter.editLetter'),
        message: t('appointmentLetter.editLetterMessage'),
        confirmLabel: t('appointmentLetter.continue'),
        variant: 'danger',
        requireText: false,
      });
      if (!ok) return;
    }
    setDraftHtml(letter?.body_html || '');
    setEditing(true);
  };

  const saveEdit = async () => {
    setSaving(true);
    try {
      const res = await hrService.updateAppointmentLetter(employee.id, letter.id, { body_html: draftHtml });
      setLetter(res.data);
      setEditing(false);
      setEmpSig('');
      setHrSig('');
      toast.success(res.message || t('appointmentLetter.updated'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'update', entity: t('appointmentLetter.theLetter') }));
    } finally {
      setSaving(false);
    }
  };

  const sign = async (party, dataUrl, name) => {
    if (!dataUrl) { toast.error(t('appointmentLetter.signFirst')); return; }
    if (!name?.trim()) { toast.error(t('appointmentLetter.signerNameRequired')); return; }
    setSigningParty(party);
    try {
      const res = await hrService.signAppointmentLetter(employee.id, letter.id, {
        party,
        signature_image: dataUrl,
        signer_name: name.trim(),
      });
      setLetter(res.data);
      if (res.data?.is_completed) {
        toast.success(t('appointmentLetter.bothSigned'));
        onFinalized?.();
      }
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'signature', fallback: t('appointmentLetter.captureFailed') }));
    } finally {
      setSigningParty(null);
    }
  };

  const requestSignature = async () => {
    setRequesting(true);
    try {
      const res = await hrService.requestAppointmentLetterSignature(employee.id, letter.id);
      setLetter(res.data);
      toast.success(res.message || t('appointmentLetter.requestSent'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'send', entity: t('appointmentLetter.signatureRequest'), fallback: t('appointmentLetter.requestFailed') }));
    } finally {
      setRequesting(false);
    }
  };

  const download = () =>
    hrService.downloadAppointmentLetter(employee.id, letter.id, `appointment-letter-${employee.employee_id}.pdf`);

  const completed = letter?.is_completed;
  const requested = !!letter?.signature_requested_at;
  const employeeSigned = !!letter?.employee?.signed;
  const hasAccount = !!letter?.employee_has_account;

  const footer = editing ? (
    <div className="flex w-full items-center justify-end gap-2">
      <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>{t('common:actions.cancel')}</Button>
      <Button onClick={saveEdit} disabled={saving}>{saving ? t('common:actions.saving') : t('misc.saveChanges')}</Button>
    </div>
  ) : (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <div className="flex gap-2">
        {completed && <Button variant="secondary" onClick={download}>{t('appointmentLetter.downloadPdf')}</Button>}
        {letter && letter.can_edit && <Button variant="secondary" onClick={startEdit}>{t('appointmentLetter.editLetterButton')}</Button>}
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onClose}>{t('common:actions.close')}</Button>
        {completed && <Button onClick={() => generate(true)} disabled={busy}>{busy ? t('misc.working') : t('appointmentLetter.generateNewButton')}</Button>}
      </div>
    </div>
  );

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('appointmentLetter.title')} size="xl" footer={footer}>
      {loading ? (
        <LoadingState message={t('common:actions.loading')} className="py-12" spinnerClassName="h-8 w-8" />
      ) : !letter ? (
        <div className="py-6 text-center">
          <p className="text-sm text-slate-600">{t('appointmentLetter.noLetterYet')}</p>
          <p className="mt-1 text-xs text-slate-400">{t('appointmentLetter.generateNewHint')}</p>
          <Button className="mt-4" onClick={() => generate(false)} disabled={busy}>
            {busy ? t('misc.generating') : t('appointmentLetter.generate')}
          </Button>
        </div>
      ) : editing ? (
        <div className="space-y-2">
          <p className="text-xs text-slate-500">
            {t('appointmentLetter.editHint')}
          </p>
          <RichTextEditor
            value={draftHtml}
            onChange={setDraftHtml}
            variant="document"
            minHeight="min-h-[50vh]"
            placeholder={t('appointmentLetter.letterTextPlaceholder')}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Letter preview (frozen snapshot). */}
          <div
            className="max-h-[40vh] overflow-y-auto rounded-lg border border-slate-200 bg-white p-5"
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(letter.body_html || '') }}
          />

          {letter.body_edited_at && !completed ? (
            <p className="text-xs text-slate-400">{t('appointmentLetter.wordingEdited', { date: formatDateTime(letter.body_edited_at) })}</p>
          ) : null}

          {completed ? (
            <div className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
              {t('appointmentLetter.completedBanner')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Employee signature */}
              <div className="rounded-lg border border-slate-200 p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-800">{t('appointmentLetter.employeeSignature')}</p>
                  {!employeeSigned && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={requestSignature}
                      disabled={requesting || !hasAccount}
                      title={hasAccount ? undefined : t('appointmentLetter.noLoginYet')}
                    >
                      {requesting ? t('misc.sending') : requested ? t('appointmentLetter.resendRequest') : t('appointmentLetter.requestSignature')}
                    </Button>
                  )}
                </div>

                {employeeSigned ? (
                  <p className="text-sm text-green-700">
                    {t('appointmentLetter.signedBy', { name: letter.employee.signer_name })}
                    {letter.employee.signed_at ? <span className="text-slate-400"> · {formatDateTime(letter.employee.signed_at)}</span> : null}
                  </p>
                ) : (
                  <>
                    {requested ? (
                      <div className="mb-3 rounded-md bg-primary-50 px-3 py-2 text-xs text-primary-800">
                        {t('appointmentLetter.requestSentLine', { date: formatDateTime(letter.signature_requested_at) })}
                        {letter.employee_account_email ? t('appointmentLetter.sentTo', { email: letter.employee_account_email }) : ''}.{' '}
                        {t('appointmentLetter.signsFromLine', { path: t('appointmentLetter.myLetterPath') })}
                      </div>
                    ) : (
                      <p className="mb-3 text-xs text-slate-500">
                        {hasAccount
                          ? t('appointmentLetter.requestHint')
                          : t('appointmentLetter.noAccountCapture')}
                      </p>
                    )}
                    <Input label={t('fields.employeeName')} value={empName} onChange={(e) => setEmpName(e.target.value)} />
                    <div className="mt-2">
                      <SignatureInput onChange={setEmpSig} />
                    </div>
                    <Button
                      className="mt-2"
                      size="sm"
                      onClick={() => sign('employee', empSig, empName)}
                      disabled={signingParty === 'employee'}
                    >
                      {signingParty === 'employee' ? t('common:actions.saving') : t('appointmentLetter.captureEmployeeSignature')}
                    </Button>
                  </>
                )}
              </div>

              {/* HR signature */}
              <div className="rounded-lg border border-slate-200 p-4">
                <p className="mb-2 text-sm font-semibold text-slate-800">{t('appointmentLetter.hrSignatory')}</p>
                {letter.hr?.signed ? (
                  <p className="text-sm text-green-700">
                    {t('appointmentLetter.signedBy', { name: letter.hr.signer_name })}
                    {letter.hr.signed_at ? <span className="text-slate-400"> · {formatDateTime(letter.hr.signed_at)}</span> : null}
                  </p>
                ) : (
                  <>
                    <Input label={t('appointmentLetter.signatoryName')} value={hrName} onChange={(e) => setHrName(e.target.value)} />
                    <div className="mt-2">
                      <SignatureInput onChange={setHrSig} />
                    </div>
                    <Button
                      className="mt-2"
                      size="sm"
                      onClick={() => sign('hr', hrSig, hrName)}
                      disabled={signingParty === 'hr'}
                    >
                      {signingParty === 'hr' ? t('common:actions.saving') : t('appointmentLetter.signAsHr')}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      <ConfirmDialogEl />
    </Modal>
  );
}
