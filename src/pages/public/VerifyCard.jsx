import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../services/api';
import LoadingState from '../../components/ui/LoadingState';
import { formatDate, formatDateTime } from '../../utils/formatters';
import { useTranslation } from 'react-i18next';

/**
 * Public QR verification page for a printed employee ID card
 * (/verify/card/:token → GET /api/verify/card/:token). Shows the cardholder as
 * printed plus the card's validity; no login, minimal personal data.
 */

const STATUS = {
  active: { key: 'active', tone: 'bg-green-50 border-green-200 text-green-800', dot: 'bg-green-500' },
  expired: { key: 'expired', tone: 'bg-amber-50 border-amber-200 text-amber-800', dot: 'bg-amber-500' },
  revoked: { key: 'revoked', tone: 'bg-rose-50 border-rose-200 text-rose-800', dot: 'bg-rose-500' },
  disabled: { key: 'disabled', tone: 'bg-slate-50 border-slate-200 text-slate-700', dot: 'bg-slate-400' },
  preview: { key: 'preview', tone: 'bg-primary-50 border-primary-200 text-primary-900', dot: 'bg-primary-500' },
  not_found: { key: 'notFound', tone: 'bg-rose-50 border-rose-200 text-rose-800', dot: 'bg-rose-500' },
};

function Row({ k, v }) {
  if (!v) return null;
  return (
    <div className="flex justify-between gap-3 border-b border-slate-100 py-1.5 text-sm last:border-0">
      <span className="text-slate-500">{k}</span>
      <span className="text-end font-medium text-slate-900">{v}</span>
    </div>
  );
}

export default function VerifyCard() {
  const { t } = useTranslation('admin');
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('not_found');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.get(`/verify/card/${encodeURIComponent(token)}`);
        if (!alive) return;
        setData(res.data?.data || null);
        setStatus(res.data?.data?.status || 'not_found');
      } catch (err) {
        if (!alive) return;
        setData(err?.data?.data || null);
        setStatus('not_found');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [token]);

  const s = STATUS[status] || STATUS.not_found;
  const org = data?.organization;
  const holder = data?.cardholder;

  return (
    <div className="flex min-h-screen items-start justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-4 flex items-center justify-center gap-2 text-slate-500">
          {org?.logo_url ? <img src={org.logo_url} alt="" className="h-7 w-7 object-contain" /> : null}
          <span className="text-sm font-semibold text-slate-700">{org?.name || t('public.verifyCard.headerFallback')}</span>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <LoadingState message={t('public.verifyCard.verifying')} className="py-12" spinnerClassName="h-8 w-8" />
          ) : (
            <>
              <div className={`flex items-start gap-3 border-b px-5 py-4 ${s.tone}`}>
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${s.dot}`} />
                <div>
                  <div className="text-base font-semibold">{t(`public.verifyCard.statuses.${s.key}Label`)}</div>
                  <div className="mt-0.5 text-xs opacity-90">{t(`public.verifyCard.statuses.${s.key}Blurb`)}</div>
                </div>
              </div>

              {holder ? (
                <div className="px-5 py-4">
                  <div className="flex items-center gap-4">
                    <div className="h-20 w-16 shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-100">
                      {holder.photo_url ? (
                        <img src={holder.photo_url} alt="" className="h-full w-full object-cover" style={{ objectPosition: '50% 25%' }} />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xl font-bold text-slate-400">{(holder.name || '?').charAt(0)}</div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-lg font-bold text-slate-900">{holder.name}</div>
                      <div className="truncate text-sm text-slate-600">{holder.title || '—'}</div>
                      <div className="truncate text-xs text-slate-400">{holder.department || '—'}</div>
                      {holder.employment_label ? (
                        <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-slate-600">{holder.employment_label}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-4">
                    <Row k={t('public.verifyCard.employeeId')} v={holder.employee_id} />
                    <Row k={t('public.verifyCard.cardNumber')} v={data.serial} />
                    <Row k={t('public.verifyCard.issued')} v={data.issued_at ? formatDate(data.issued_at) : null} />
                    <Row k={t('public.verifyCard.expires')} v={data.expires_at ? formatDate(data.expires_at) : t('public.verifyCard.noExpiry')} />
                  </div>
                </div>
              ) : null}

              <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">
                {data?.verified_at ? t('public.verifyCard.checkedPrefix', { date: formatDateTime(data.verified_at) }) : ''}
                {t('public.verifyCard.footerText', { org: org?.name || t('public.verifyCard.issuingOrganization') })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
