import { useCallback, useEffect, useState } from 'react';
import { Button, Input, LoadingState } from '../../../components';
import SignatureInput from '../../../components/ui/SignatureInput';
import { useToast } from '../../../components/ui/Toast';
import hrService from '../../../services/hrService';
import { getErrorMessage } from '../../../utils/apiError';
import { sanitizeHtml } from '../../../utils/sanitizeHtml';
import { formatDateTime } from '../../../utils/formatters';
import useAuth from '../../../hooks/useAuth';
import { useTranslation } from 'react-i18next';

/**
 * The "Appointment Letter" section of HR → My Documents: review and sign your
 * own letter after HR sends a signature request (email / in-app / push deep-link
 * here). Shows a quiet placeholder until HR has sent a letter; once both parties
 * sign, the finalized PDF can be downloaded.
 */
export default function MyAppointmentLetterSection() {
  const { t } = useTranslation('hr');
  const toast = useToast();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [letter, setLetter] = useState(null);
  const [name, setName] = useState('');
  const [sig, setSig] = useState('');
  const [signing, setSigning] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await hrService.getMyAppointmentLetter();
      setLetter(res.data || null);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: t('myAppointmentLetter.yourLetter') }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (user?.name && !name) setName(user.name); }, [user?.name, name]);

  const sign = async () => {
    if (!sig) { toast.error(t('myAppointmentLetter.drawFirst')); return; }
    if (!name.trim()) { toast.error(t('myAppointmentLetter.fullNameRequired')); return; }
    setSigning(true);
    try {
      const res = await hrService.signMyAppointmentLetter(letter.id, { signature_image: sig, signer_name: name.trim() });
      setLetter(res.data);
      toast.success(res.message || t('myAppointmentLetter.signatureSaved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'signature', fallback: t('myAppointmentLetter.signatureSaveFailed') }));
    } finally {
      setSigning(false);
    }
  };

  const download = () => hrService.downloadMyAppointmentLetter(letter.id, 'appointment-letter.pdf');

  const completed = !!letter?.is_completed;
  const signed = !!letter?.employee?.signed;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">{t('myAppointmentLetter.title')}</h2>
          <p className="text-xs text-slate-500">{t('myAppointmentLetter.subtitle')}</p>
        </div>
        {completed ? <Button size="sm" variant="secondary" onClick={download}>{t('appointmentLetter.downloadPdf')}</Button> : null}
      </div>

      {loading ? (
        <LoadingState message={t('common:actions.loading')} className="py-8" spinnerClassName="h-6 w-6" />
      ) : error ? (
        <div className="flex items-center justify-between gap-2 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <span>{error}</span>
          <Button size="sm" variant="secondary" onClick={load}>{t('myAppointmentLetter.retry')}</Button>
        </div>
      ) : !letter ? (
        <p className="rounded-md bg-slate-50 px-3 py-3 text-sm text-slate-500">
          {t('myAppointmentLetter.noLetter')}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div
              className="max-h-[60vh] overflow-y-auto rounded-lg border border-slate-200 bg-white p-5"
              // eslint-disable-next-line react/no-danger
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(letter.body_html || '') }}
            />
          </div>

          <div className="space-y-4">
            {completed ? (
              <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
                <p className="font-semibold">{t('myAppointmentLetter.fullySigned')}</p>
                <p className="mt-1 text-xs">
                  {t('myAppointmentLetter.signedByYou')}{letter.employee?.signed_at ? t('myAppointmentLetter.askedOn', { date: formatDateTime(letter.employee.signed_at) }) : ''} {t('myAppointmentLetter.andByName', { name: letter.hr?.signer_name || 'HR' })}{letter.hr?.signed_at ? t('myAppointmentLetter.askedOn', { date: formatDateTime(letter.hr.signed_at) }) : ''}.{' '}
                  {t('myAppointmentLetter.keepCopy')}
                </p>
              </div>
            ) : signed ? (
              <div className="rounded-lg border border-primary-200 bg-primary-50 p-4 text-sm text-primary-900">
                <p className="font-semibold">{t('myAppointmentLetter.thanksSigned')}</p>
                <p className="mt-1 text-xs">
                  {t('myAppointmentLetter.thanksBody', { date: letter.employee?.signed_at ? formatDateTime(letter.employee.signed_at) : '' })}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <p className="text-sm font-semibold text-slate-800">{t('myAppointmentLetter.signYourLetter')}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {t('myAppointmentLetter.signPrompt', { asker: letter.signature_requested_by_name ? t('myAppointmentLetter.askedToSign', { name: letter.signature_requested_by_name }) : t('myAppointmentLetter.hrAskedToSign'), onDate: letter.signature_requested_at ? t('myAppointmentLetter.askedOn', { date: formatDateTime(letter.signature_requested_at) }) : '' })}
                </p>
                <div className="mt-3">
                  <Input label={t('myAppointmentLetter.yourFullName')} value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="mt-2">
                  <SignatureInput onChange={setSig} />
                </div>
                <Button className="mt-3 w-full" onClick={sign} disabled={signing}>
                  {signing ? t('common:actions.saving') : t('myAppointmentLetter.signAndAccept')}
                </Button>
                <p className="mt-2 text-[11px] text-slate-400">
                  {t('myAppointmentLetter.signConfirm')}
                </p>
              </div>
            )}

            {letter.hr?.signed && !completed ? (
              <p className="text-xs text-slate-400">{t('myAppointmentLetter.hrSignedOn', { date: formatDateTime(letter.hr.signed_at) })}</p>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
