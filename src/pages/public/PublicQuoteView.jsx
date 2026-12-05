import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import quoteService from '../../services/quoteService';
import LoadingState from '../../components/ui/LoadingState';
import SignaturePad from '../../components/ui/SignaturePad';
import QuoteDocument from '../products/QuoteDocument';
import { useToast } from '../../components/ui/Toast';
import { useTranslation } from 'react-i18next';

function Centered({ children }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">{children}</div>;
}

export default function PublicQuoteView() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const { token } = useParams();
  const toast = useToast();
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [acting, setActing] = useState(false);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [signature, setSignature] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [result, setResult] = useState(null);
  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [actionError, setActionError] = useState(null);

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await quoteService.getPublic(token);
      setQuote(res.data);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || t('public.quote.notFoundFallback'));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const respond = async (action) => {
    setActionError(null);
    try {
      setActing(true);
      if (action === 'accept') {
        if (quote.require_signature && !signature) {
          setActionError(t('public.quote.signatureRequiredError'));
          return;
        }
        if (quote.require_signature && !name.trim()) {
          setActionError(t('public.quote.nameRequiredError'));
          return;
        }
        if (quote.require_signature && quote.terms && !agreeTerms) {
          setActionError(t('public.quote.agreeRequiredError'));
          return;
        }
        await quoteService.accept(token, {
          name: name.trim() || undefined,
          title: title.trim() || undefined,
          signature_image: signature || undefined,
          agree_terms: agreeTerms,
        });
        setResult('accepted');
        // Refresh so the signature appears on the document.
        const res = await quoteService.getPublic(token);
        setQuote(res.data);
      } else {
        await quoteService.decline(token, { name: name.trim() || undefined });
        setResult('declined');
      }
    } catch (err) {
      setActionError(err?.response?.data?.message || t('public.quote.responseFailedError'));
    } finally {
      setActing(false);
    }
  };

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setCouponError('');
    setCouponBusy(true);
    try {
      const res = await quoteService.applyPublicCoupon(token, code);
      setQuote(res.data);
      setCouponInput('');
    } catch (err) {
      setCouponError(
        err?.response?.data?.errors?.coupon_code?.[0]
          || err?.response?.data?.message
          || err?.message
          || t('public.quote.couponInvalidError'),
      );
    } finally {
      setCouponBusy(false);
    }
  };

  const removeCoupon = async () => {
    setCouponBusy(true);
    try {
      const res = await quoteService.removePublicCoupon(token);
      setQuote(res.data);
    } catch {
      /* ignore */
    } finally {
      setCouponBusy(false);
    }
  };

  const downloadPdf = async () => {
    try {
      const blob = await quoteService.fetchPublicPdfBlob(token);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${quote.quote_number || 'quote'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t('public.quote.downloadPdfError'));
    }
  };

  if (loading) {
    return (
      <Centered>
        <LoadingState message={t('public.quote.loadingQuote')} className="py-12" spinnerClassName="h-8 w-8" />
      </Centered>
    );
  }
  if (error && !quote) {
    return (
      <Centered>
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-semibold text-slate-800">{t('public.quote.unavailableTitle')}</p>
          <p className="mt-1 text-sm text-rose-600">{error}</p>
        </div>
      </Centered>
    );
  }
  if (!quote) return null;

  const seller = quote.seller || { name: quote.from || t('public.quote.quoteFallback') };
  const decided = result || ['accepted', 'declined', 'converted'].includes(quote.status);
  const expired = quote.is_expired && !decided;
  const finalStatus = result || quote.status;
  const requireSig = Boolean(quote.require_signature);

  // Normalize company shape for QuoteDocument (public may send a string name).
  const docQuote = {
    ...quote,
    company: typeof quote.company === 'string'
      ? { name: quote.company }
      : quote.company,
    status: finalStatus,
  };

  const acceptPanel = (
    <div className="no-print mt-5 border-t border-slate-100 pt-4">
      {/* Coupon */}
      {!decided && !expired ? (
        <div className="mb-4 flex justify-end">
          <div className="w-full sm:w-80">
            {quote.coupon_code ? (
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                <span className="text-xs text-emerald-700">
                  {t('public.quote.couponLabel')} <span className="font-semibold">{quote.coupon_code}</span> {t('public.quote.applied')}
                </span>
                <button type="button" onClick={removeCoupon} disabled={couponBusy} className="text-xs font-medium text-emerald-700 hover:underline disabled:opacity-60">
                  {tc('actions.remove')}
                </button>
              </div>
            ) : (
              <div>
                <div className="flex gap-2">
                  <input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyCoupon(); } }}
                    placeholder={t('public.quote.couponPlaceholder')}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm uppercase tracking-wide text-slate-900 shadow-sm placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                  />
                  <button
                    type="button"
                    onClick={applyCoupon}
                    disabled={couponBusy || !couponInput.trim()}
                    className="inline-flex h-9 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                  >
                    {couponBusy ? '…' : tc('actions.apply')}
                  </button>
                </div>
                {couponError ? <p className="mt-1 text-xs text-rose-600">{couponError}</p> : null}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {decided ? (
        <div
          className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
            finalStatus === 'declined'
              ? 'border border-rose-200 bg-rose-50 text-rose-700'
              : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          {finalStatus === 'declined'
            ? t('public.quote.declinedMessage')
            : t('public.quote.acceptedMessage')}
        </div>
      ) : expired ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
          {t('public.quote.cannotAccept')}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 sm:p-4">
          <p className="text-xs font-semibold text-slate-700">{t('public.quote.readyToProceed')}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {requireSig
              ? t('public.quote.acceptHintSig')
              : t('public.quote.acceptHintNoSig')}
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t('public.quote.fullName')} {requireSig ? <span className="text-red-500">*</span> : <span className="font-normal text-slate-400">{t('public.quote.optional')}</span>}
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                placeholder={t('public.quote.fullName')}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t('public.quote.titleLabel')} <span className="font-normal text-slate-400">{t('public.quote.optional')}</span>
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
                placeholder={t('public.quote.titlePlaceholder')}
              />
            </div>
          </div>

          {requireSig ? (
            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                {t('public.quote.signature')} <span className="text-red-500">*</span>
              </label>
              <SignaturePad onChange={setSignature} height={120} />
            </div>
          ) : null}

          {requireSig && quote.terms ? (
            <label className="mt-3 flex items-start gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
              />
              <span>{t('public.quote.agreeTerms')}</span>
            </label>
          ) : null}

          {actionError ? <p className="mt-2 text-xs text-rose-600">{actionError}</p> : null}

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => respond('accept')}
              disabled={acting}
              className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 disabled:opacity-60"
            >
              {acting ? t('public.quote.pleaseWait') : requireSig ? t('public.quote.signAccept') : t('public.quote.acceptQuote')}
            </button>
            <button
              type="button"
              onClick={() => respond('decline')}
              disabled={acting}
              className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              {t('public.quote.decline')}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100 px-3 py-6 sm:px-4 sm:py-8">
      <div className="mx-auto max-w-3xl">
        <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-500">
            {t('public.quote.quoteFrom')} <span className="font-semibold text-slate-700">{seller.name}</span>
            {quote.multi_page ? (
              <span className="ms-2 rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                {t('public.quote.multiPage')}
              </span>
            ) : null}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 shadow-sm transition-colors hover:bg-slate-50"
            >
              {t('public.quote.print')}
            </button>
            <button
              type="button"
              onClick={downloadPdf}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary-600 px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-primary-700"
            >
              {t('public.quote.downloadPdf')}
            </button>
          </div>
        </div>

        {expired && (
          <div className="no-print mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
            {t('public.quote.expiredBanner')}
          </div>
        )}

        <QuoteDocument
          quote={docQuote}
          printId="public-quote-print"
          footerSlot={acceptPanel}
        />

        <p className="no-print mt-3 text-center text-[11px] text-slate-400">
          {t('public.quote.questionsFooter')}
        </p>
      </div>
    </div>
  );
}
