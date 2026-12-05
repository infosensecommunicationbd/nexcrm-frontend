import { useEffect, useState } from 'react';
import incentiveService from '../../../services/incentiveService';
import Tooltip from '../../../components/ui/Tooltip';
import { getErrorMessage } from '../../../utils/apiError';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { formatPhoneDisplay } from '../../../utils/phoneFormat';

const currency = (n) =>
  new Intl.NumberFormat(i18n.language || 'en-US', { style: 'currency', currency: 'USD' }).format(Number(n) || 0);

/**
 * Printable per-employee incentive invoice. Modeled on the deal InvoiceDocument:
 * the toolbar is `.no-print`, and an @media-print block isolates the paper
 * (#incentive-invoice-print) so the surrounding chrome never ends up on paper.
 */
export default function IncentiveInvoice({ open, onClose, employeeId, fiscalYear }) {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !employeeId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    incentiveService.invoice(employeeId, fiscalYear ? { fiscal_year: fiscalYear } : {})
      .then((r) => { if (!cancelled) setData(r.data); })
      .catch((e) => { if (!cancelled) setError(getErrorMessage(e, { action: 'load', entity: 'the invoice' })); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, employeeId, fiscalYear]);

  if (!open) return null;

  const inv = data || {};
  const totals = inv.totals || {};
  const company = inv.company || {};
  const employee = inv.employee || {};

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="mx-auto max-w-3xl">
        {/* Toolbar — hidden when printing */}
        <div className="no-print mb-4 flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-white">{t('invoice.title')}</h3>
          <div className="flex items-center gap-2">
            <Tooltip title={t('invoice.print')} description={t('invoice.printDescription')}>
              <button type="button" onClick={() => window.print()} disabled={loading || !!error} className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow hover:bg-slate-100 disabled:opacity-50">
                {t('invoice.printSavePdf')}
              </button>
            </Tooltip>
            <button type="button" onClick={onClose} className="rounded-lg border border-white/40 px-4 py-2 text-sm font-medium text-white hover:bg-white/10">
              {tc('actions.close')}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">{t('invoice.generating')}</div>
        ) : error ? (
          <div className="rounded-2xl bg-white p-10 text-center text-sm text-red-600">{error}</div>
        ) : (
          <div id="incentive-invoice-print" className="rounded-2xl border border-slate-200 bg-white p-8 shadow-2xl">
            {/* Letterhead */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-5">
              <div className="flex items-center gap-3">
                {company.logo_url ? <img src={company.logo_url} alt="" className="h-12 w-12 rounded object-contain" /> : null}
                <div>
                  <div className="text-lg font-bold text-slate-900">{company.name || t('invoice.companyFallback')}</div>
                  {company.address ? <div className="text-xs text-slate-500">{company.address}</div> : null}
                  <div className="text-xs text-slate-500">
                    {[company.email, formatPhoneDisplay(company.phone), company.website].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </div>
              <div className="text-end">
                <div className="text-sm font-semibold text-slate-900">{t('invoice.header')}</div>
                <div className="text-xs text-slate-500">{inv.invoice_number}</div>
                <div className="text-xs text-slate-500">{t('invoice.issued', { date: inv.issued_date })}</div>
                {inv.fiscal_year ? <div className="text-xs text-slate-500">{t('invoice.fiscalYear', { year: inv.fiscal_year })}</div> : null}
              </div>
            </div>

            {/* Bill to */}
            <div className="mt-5">
              <div className="text-[10px] uppercase tracking-wide text-slate-400">{t('invoice.billTo')}</div>
              <div className="text-sm font-medium text-slate-900">{employee.name}</div>
              <div className="text-xs text-slate-500">
                {[employee.email, employee.designation, employee.department].filter(Boolean).join(' · ')}
              </div>
            </div>

            {/* KPI grid */}
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[
                { label: t('invoice.earned'), value: totals.earned, tone: 'text-emerald-600' },
                { label: t('status.paid'), value: totals.paid, tone: 'text-primary-700' },
                { label: t('invoice.outstanding'), value: totals.outstanding, tone: 'text-amber-600' },
              ].map((k) => (
                <div key={k.label} className="rounded-lg border border-slate-200 p-3 text-center">
                  <div className="text-[10px] uppercase tracking-wide text-slate-400">{k.label}</div>
                  <div className={`text-lg font-bold ${k.tone}`}>{currency(k.value)}</div>
                </div>
              ))}
            </div>

            {/* Goals with an incentive */}
            <div className="mt-6">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('invoice.goalIncentives')}</div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-start text-xs text-slate-400">
                    <th className="py-1.5">{t('invoice.goal')}</th><th>{t('status.statusLabel')}</th><th>{t('invoice.cycle')}</th><th>{t('invoice.due')}</th><th className="text-end">{t('invoice.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(inv.goals || []).length === 0 ? (
                    <tr><td colSpan={5} className="py-3 text-center text-xs text-slate-400">{t('invoice.noGoalIncentives')}</td></tr>
                  ) : (inv.goals || []).map((g) => (
                    <tr key={g.id} className="border-b border-slate-50">
                      <td className="py-1.5 text-slate-700">{g.title}</td>
                      <td className="text-slate-500">{g.status}</td>
                      <td className="text-slate-500">{g.cycle}</td>
                      <td className="text-slate-500">{g.due_date || '—'}</td>
                      <td className="text-end font-medium text-slate-700">{currency(g.incentive_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Payout records */}
            <div className="mt-6">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('invoice.payouts')}</div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-start text-xs text-slate-400">
                    <th className="py-1.5">{t('status.date')}</th><th>{t('status.statusLabel')}</th><th>{t('invoice.notes')}</th><th className="text-end">{t('invoice.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(inv.payouts || []).length === 0 ? (
                    <tr><td colSpan={4} className="py-3 text-center text-xs text-slate-400">{t('invoice.noPayouts')}</td></tr>
                  ) : (inv.payouts || []).map((p) => (
                    <tr key={p.id} className="border-b border-slate-50">
                      <td className="py-1.5 text-slate-500">{p.date || '—'}</td>
                      <td className="text-slate-500">{p.status}</td>
                      <td className="max-w-[260px] truncate text-slate-500" title={p.notes || ''}>{p.notes || '—'}</td>
                      <td className="text-end font-medium text-slate-700">{currency(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Total in words */}
            {inv.total_in_words ? (
              <div className="mt-5 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
                <span className="font-medium text-slate-700">{t('invoice.earnedInWords')}</span> {inv.total_in_words}
              </div>
            ) : null}

            {/* Signature */}
            {inv.approver ? (
              <div className="mt-8 flex items-end justify-between">
                <div className="text-xs text-slate-400 max-w-sm">
                  {t('invoice.snapshotNote')}
                </div>
                <div className="text-end">
                  <div className="h-10 border-b border-slate-300" style={{ width: 180 }} />
                  <div className="mt-1 text-sm font-medium text-slate-900">{inv.approver.name}</div>
                  <div className="text-xs text-slate-500">{t('invoice.signed', { role: inv.approver.role, date: inv.approver.signed_date })}</div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Print isolation: when printing, show only the invoice paper. */}
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #incentive-invoice-print, #incentive-invoice-print * { visibility: visible !important; }
          #incentive-invoice-print { position: absolute; inset-inline-start: 0; top: 0; width: 100%; margin: 0 !important; border: none !important; border-radius: 0 !important; box-shadow: none !important; }
          .no-print { display: none !important; }
          @page { margin: 14mm; }
        }
      `}</style>
    </div>
  );
}
