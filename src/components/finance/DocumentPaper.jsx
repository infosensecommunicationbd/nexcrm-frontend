/**
 * Shared chrome pieces for printable finance documents (Invoice, Quote).
 * Keeps navy brand bar, compact density, and primary total bar consistent.
 */
import { useTranslation } from 'react-i18next';
import { formatPhoneDisplay } from '../../utils/phoneFormat';

export function docInitials(name) {
  if (!name) return 'CO';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function DocumentPaperShell({
  id,
  stamp,
  children,
  className = '',
  accentColor,
  pageLabel,
}) {
  const barStyle = accentColor
    ? { background: accentColor }
    : undefined;
  return (
    <div
      id={id}
      className={`relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg ${className}`}
    >
      {/* Brand accent — org/quote color when provided, else navy gradient */}
      <div
        className={`h-1.5 w-full ${accentColor ? '' : 'bg-gradient-to-r from-primary-600 via-primary-500 to-primary-700'}`}
        style={barStyle}
      />
      <div className="relative px-3 py-4 sm:px-7 sm:py-6">
        {pageLabel ? (
          <p className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">{pageLabel}</p>
        ) : null}
        {stamp ? (
          <div
            className={`pointer-events-none absolute end-6 top-16 hidden rotate-12 rounded-md border-[3px] px-3 py-1 text-xl font-extrabold uppercase tracking-widest opacity-70 sm:block ${stamp.cls}`}
          >
            {stamp.text}
          </div>
        ) : null}
        {/* Below sm the rotated corner stamp is hidden — a compact inline pill keeps
            the terminal status (Paid / Overdue / Cancelled) visible on a phone. */}
        {stamp ? (
          <div
            className={`mb-3 inline-flex rounded-md border-2 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-widest sm:hidden ${stamp.cls}`}
          >
            {stamp.text}
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

export function DocumentSellerBlock({ seller, showAddress = true, accentColor }) {
  const { t } = useTranslation('finance');
  // DOCUMENT LANGUAGE NOTE: this fallback lands in printed documents; it follows
  // the active UI language (see the note in InvoiceDocument.jsx).
  const name = seller?.name || t('fallbacks.yourCompany');
  return (
    <div className="flex items-start gap-3">
      {seller?.logo_url ? (
        <img
          src={seller.logo_url}
          alt={name}
          className="h-11 w-11 rounded-lg border border-slate-100 object-contain"
        />
      ) : (
        <div
          className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-600 text-sm font-bold text-white"
          style={accentColor ? { background: accentColor } : undefined}
        >
          {docInitials(name)}
        </div>
      )}
      <div className="min-w-0">
        <p className="text-base font-bold tracking-tight text-slate-900">{name}</p>
        {showAddress && seller?.address ? (
          <p className="mt-0.5 max-w-xs whitespace-pre-line text-[11px] leading-relaxed text-slate-500">
            {seller.address}
          </p>
        ) : null}
        {(seller?.email || seller?.phone) ? (
          <p className="mt-0.5 text-[11px] text-slate-500">
            {[seller.email, formatPhoneDisplay(seller.phone)].filter(Boolean).join(' · ')}
          </p>
        ) : null}
        {seller?.website ? (
          <p className="text-[11px] text-slate-400">{seller.website}</p>
        ) : null}
      </div>
    </div>
  );
}

export function DocumentTitleBlock({ title, number, badge, sentLabel, accentColor }) {
  return (
    <div className="shrink-0 sm:text-end">
      <p
        className="text-2xl font-extrabold uppercase tracking-tight text-primary-700"
        style={accentColor ? { color: accentColor } : undefined}
      >
        {title}
      </p>
      {number ? <p className="mt-0.5 text-sm font-semibold text-slate-600">{number}</p> : null}
      {badge ? <div className="mt-1.5 sm:flex sm:justify-end">{badge}</div> : null}
      {sentLabel ? (
        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          {sentLabel}
        </p>
      ) : null}
    </div>
  );
}

export function DocumentMetaRow({ label, value }) {
  if (value == null || value === '') return null;
  return (
    <div className="flex justify-between gap-4 text-xs sm:justify-end sm:gap-6">
      <span className="shrink-0 text-slate-400">{label}</span>
      <span
        className="max-w-[60%] truncate font-medium text-slate-700 sm:max-w-[14rem]"
        title={typeof value === 'string' || typeof value === 'number' ? String(value) : undefined}
      >
        {value}
      </span>
    </div>
  );
}

export function DocumentPartyBlock({ label, primary, secondary, lines = [], email, phone }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <div className="mt-1 text-sm font-semibold text-slate-900">{primary || '—'}</div>
      {secondary ? <div className="text-xs text-slate-500">{secondary}</div> : null}
      {lines.map((line, i) => (
        <p key={i} className="text-xs text-slate-500">{line}</p>
      ))}
      {email ? <p className="mt-0.5 text-xs text-slate-500">{email}</p> : null}
      {phone ? <p className="text-xs text-slate-500">{formatPhoneDisplay(phone)}</p> : null}
    </div>
  );
}

export function DocumentTable({ headers, children }) {
  return (
    <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full text-xs sm:text-sm">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
          <tr>
            {headers.map((h) => (
              <th
                key={h.key || h.label}
                className={`px-3 py-2 font-semibold ${h.align === 'right' ? 'text-end' : 'text-start'}`}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function DocumentTotals({ rows, emphasis, accentColor }) {
  return (
    <div className="mt-4 flex justify-end">
      <div className="w-full max-w-[15rem] space-y-1.5 text-sm">
        {rows.map((row) => (
          <div
            key={row.label}
            className={`flex justify-between gap-4 ${row.tone === 'danger' ? 'text-rose-600' : row.tone === 'success' ? 'text-emerald-600' : 'text-slate-500'}`}
          >
            <span>{row.label}</span>
            <span className={row.bold ? 'font-semibold text-slate-800' : ''}>{row.value}</span>
          </div>
        ))}
        {emphasis ? (
          <div
            className="mt-1 flex items-center justify-between rounded-lg bg-primary-600 px-3 py-2 text-white shadow-sm"
            style={accentColor ? { background: accentColor } : undefined}
          >
            <span className="text-xs font-medium">{emphasis.label}</span>
            <span className="text-base font-bold tabular-nums">{emphasis.value}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function DocumentNoteBlock({ title, children, html = false }) {
  if (!children) return null;
  return (
    <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{title}</p>
      {html && typeof children === 'string' ? (
        <div
          className="quote-rich-html mt-1 text-xs leading-relaxed text-slate-600 [&_a]:text-primary-600 [&_a]:underline [&_blockquote]:border-s-2 [&_blockquote]:border-slate-300 [&_blockquote]:ps-2 [&_blockquote]:italic [&_h2]:mb-1 [&_h2]:mt-1.5 [&_h2]:text-sm [&_h2]:font-bold [&_img]:my-2 [&_img]:max-h-[28rem] [&_img]:max-w-full [&_img]:rounded-md [&_ol]:list-decimal [&_ol]:ps-4 [&_p]:mb-1.5 [&_ul]:list-disc [&_ul]:ps-4 [&_.quote-img-wrap]:my-2"
          dangerouslySetInnerHTML={{ __html: children }}
        />
      ) : (
        <div className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600">{children}</div>
      )}
    </div>
  );
}

export function DocumentFooter({ children, html = false }) {
  return (
    <div className="mt-6 border-t border-slate-100 pt-3 text-center text-[11px] text-slate-400">
      {html && typeof children === 'string' ? (
        <div
          className="quote-rich-html mx-auto max-w-prose [&_a]:text-primary-600 [&_img]:mx-auto [&_img]:my-2 [&_img]:max-h-40 [&_img]:max-w-full [&_img]:rounded [&_p]:mb-1"
          dangerouslySetInnerHTML={{ __html: children }}
        />
      ) : (
        children
      )}
    </div>
  );
}

export function documentPrintStyle(printId) {
  return `
    @media print {
      body * { visibility: hidden !important; }
      #${printId}, #${printId} * { visibility: visible !important; }
      #${printId} {
        position: absolute; left: 0; top: 0; width: 100%;
        margin: 0 !important; border: none !important; border-radius: 0 !important; box-shadow: none !important;
      }
      .quote-print-page {
        break-after: page;
        page-break-after: always;
        margin: 0 !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
      }
      .quote-print-page:last-child {
        break-after: auto;
        page-break-after: auto;
      }
      .no-print { display: none !important; }
      @page { margin: 12mm; }
    }
  `;
}
