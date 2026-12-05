import { QRCodeCanvas } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';

/**
 * Employee ID card previews (portrait lanyard badge), driven by the API card
 * model (GET /hr/employees/{id}/id-card/current or GET /hr/my-documents → id_card):
 *
 *   { size:{width,height}, colors:{primary,secondary,on_primary,on_secondary,key_bg,value_bg},
 *     shapes:{front:{…}, back:{…}}  (SVG polygon point lists in card points),
 *     org:{name,logo_url,initial,address,phone,email},
 *     employee:{first_name,last_name,full_name,name_pt,title,photo_url,initials,employment_label,…},
 *     rows:{front:[[label,value],…], back:[…]}, card: null | {serial,status,issued_at,expires_at,…},
 *     verify_url, signatures:{hr:{image,name}|null,…}, terms }
 *
 * Layout mirrors the server PDF (documents/id-card/*.blade.php) at 1.4 px per
 * point — a CR80 portrait card is 153.07 × 242.65 pt → 214 × 340 px — so the
 * preview, the print window and the PDF agree.
 */

export const ID_CARD_FRONT_ID = 'idcard-front';
export const ID_CARD_BACK_ID = 'idcard-back';
export const ID_CARD_QR_FRONT = 'idcard-qr-canvas';

const W_PT = 153.07;
const H_PT = 242.65;
const px = (pt) => Math.round(pt * 1.4 * 100) / 100;
const W = px(W_PT);
const H = px(H_PT);

const DEFAULT_COLORS = {
  primary: '#0f1b4c',
  secondary: '#1d7ad8',
  on_primary: '#ffffff',
  on_secondary: '#ffffff',
  key_bg: '#e4effa',
  value_bg: '#f1f7fd',
};

function Shapes({ side, shapes, colors }) {
  const s = shapes?.[side];
  if (!s) return null;
  return (
    <svg className="absolute inset-0" width={W} height={H} viewBox={`0 0 ${W_PT} ${H_PT}`} aria-hidden="true">
      <polygon points={s.top_secondary} fill={colors.secondary} />
      <polygon points={s.top_primary} fill={colors.primary} />
      <polygon points={s.bottom_primary} fill={colors.primary} />
      <polygon points={s.bottom_secondary} fill={colors.secondary} />
    </svg>
  );
}

/**
 * Line-height = 1.22 × font-size (Inter's natural height) everywhere, positioned with padding —
 * dompdf stacks any extra leading above the glyphs, so this is the only way both renderers agree.
 */
const lh = (pt) => `${px(pt * 1.22)}px`;

/** Facts rows: fixed 10.5pt rows with a 1pt white gutter — tinted key cells, lighter value cells (same rows as the PDF). */
function Facts({ rows, colors, top, height }) {
  const cell = { height: px(10.5), paddingTop: px(1.6), paddingLeft: px(5), fontSize: px(6), lineHeight: lh(6) };
  return (
    <div className="absolute overflow-hidden" style={{ top: px(top), left: px(12), width: px(129), height: px(height) }}>
      {rows.map(([k, v, pt]) => {
        // The server measures each value with the card font and shrinks (or ellipsizes) it to fit the cell.
        const vp = Number(pt) || 6;
        const value = { ...cell, paddingLeft: px(4), fontSize: px(vp), lineHeight: lh(vp), paddingTop: px((10.5 - vp * 1.22) / 2) };
        return (
          <div key={k} className="flex overflow-hidden" style={{ height: px(10.5), marginBottom: px(1) }}>
            <div className="shrink-0 overflow-hidden text-ellipsis whitespace-nowrap font-bold" style={{ ...cell, width: px(50), background: colors.key_bg, color: colors.primary }}>{k}</div>
            <div className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap" style={{ ...value, background: colors.value_bg, color: '#1e293b' }}>{v}</div>
          </div>
        );
      })}
    </div>
  );
}

function CardShell({ id, children }) {
  return (
    <div id={id} className="relative shrink-0 overflow-hidden rounded-[10px] border border-slate-200 bg-white font-sans shadow-sm" style={{ width: W, height: H }}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ FRONT */

export function IdCardFront({ m }) {
  const { t } = useTranslation('hr');
  if (!m) return null;
  const e = m.employee || {};
  const org = m.org || {};
  const c = { ...DEFAULT_COLORS, ...(m.colors || {}) };
  const hasLogo = !!org.logo_url;
  const namePt = Number(e.name_pt) || 11;

  return (
    <CardShell id={ID_CARD_FRONT_ID}>
      <Shapes side="front" shapes={m.shapes} colors={c} />

      {hasLogo ? (
        <div className="absolute flex items-center justify-center rounded-full bg-white" style={{ top: px(9), left: px(10), width: px(24), height: px(24) }}>
          <img src={org.logo_url} alt="" className="object-contain" style={{ width: px(16), height: px(16) }} />
        </div>
      ) : null}
      <div
        className="absolute overflow-hidden font-bold"
        style={{ top: px(11), left: px(hasLogo ? 40 : 12), width: px(hasLogo ? 103 : 129), height: px(24), fontSize: px(7.5), lineHeight: `${px(12)}px`, color: c.on_primary }}
      >
        {org.name}
      </div>

      {!m.card ? (
        <div
          className="absolute rounded-sm border font-bold"
          style={{ top: px(36), right: px(8), fontSize: px(5.5), lineHeight: lh(5.5), letterSpacing: px(0.5), padding: `${px(1)}px ${px(3)}px`, color: c.on_primary, borderColor: c.on_primary }}
        >
          {t('idCard.previewNotIssued')}
        </div>
      ) : null}

      {/* Round photo with a white ring, overlapping the brand shapes */}
      <div className="absolute rounded-full bg-white" style={{ top: px(45), left: px(43.5), width: px(66), height: px(66) }}>
        <div className="absolute overflow-hidden rounded-full bg-slate-200" style={{ top: px(2), left: px(2), width: px(62), height: px(62) }}>
          {e.photo_url ? (
            <img src={e.photo_url} alt={e.full_name || ''} className="h-full w-full object-cover" style={{ objectPosition: '50% 25%' }} />
          ) : (
            <div className="flex h-full w-full items-center justify-center font-bold text-slate-500" style={{ fontSize: px(24), lineHeight: lh(24) }}>{e.initials || '?'}</div>
          )}
        </div>
      </div>

      <div
        className="absolute overflow-hidden whitespace-nowrap text-center uppercase"
        style={{ top: px(113), left: px(8), width: px(137), height: px(14), fontSize: px(namePt), lineHeight: lh(namePt), paddingTop: px((14 - namePt * 1.22) / 2), letterSpacing: px(0.2), color: c.primary }}
      >
        <b className="font-bold">{e.first_name}</b>
        {e.last_name ? ` ${e.last_name}` : ''}
      </div>
      <div className="absolute overflow-hidden whitespace-nowrap text-center" style={{ top: px(129), left: px(8), width: px(137), height: px(13) }}>
        {e.title ? (
          <span className="inline-block max-w-full overflow-hidden rounded-sm font-bold" style={{ background: c.secondary, color: c.on_secondary, fontSize: px(Number(e.title_pt) || 6.5), lineHeight: lh(Number(e.title_pt) || 6.5), padding: `${px(2)}px ${px(7)}px` }}>
            {e.title}
          </span>
        ) : null}
      </div>

      <Facts rows={m.rows?.front || []} colors={c} top={145} height={58} />

      <div className="absolute" style={{ top: px(207), left: px(12) }}>
        <QRCodeCanvas id={ID_CARD_QR_FRONT} value={m.verify_url || ''} size={Math.round(px(26))} level="L" />
      </div>

      <div className="absolute font-bold" style={{ bottom: px(3.5), right: px(7), fontSize: px(5.5), lineHeight: lh(5.5), letterSpacing: px(0.8), color: c.on_secondary }}>
        {e.employment_label}
      </div>
    </CardShell>
  );
}

/* ------------------------------------------------------------------ BACK */

export function IdCardBack({ m }) {
  const { t } = useTranslation('hr');
  if (!m) return null;
  const org = m.org || {};
  const c = { ...DEFAULT_COLORS, ...(m.colors || {}) };
  const sig = m.signatures?.hr;

  return (
    <CardShell id={ID_CARD_BACK_ID}>
      <Shapes side="back" shapes={m.shapes} colors={c} />

      <div className="absolute text-center font-bold" style={{ top: px(10), left: px(8), width: px(137), fontSize: px(5.5), lineHeight: lh(5.5), letterSpacing: px(1), color: c.secondary }}>{t('idCard.companyAddress')}</div>
      <div className="absolute truncate text-center font-bold" style={{ top: px(19), left: px(8), width: px(137), fontSize: px(7.5), lineHeight: lh(7.5), color: c.on_primary }}>{org.name}</div>
      {/* Wrapping paragraphs use a 1.6em pitch — the tightest dompdf will lay wrapped lines — so the PDF matches. */}
      <div className="absolute overflow-hidden text-center" style={{ top: px(29), left: px(12), width: px(129), height: px(39), fontSize: px(6), lineHeight: `${px(9.6)}px`, color: c.on_primary }}>
        {org.address || '—'}
        {org.phone ? <div className="truncate" style={{ fontSize: px(Number(org.phone_pt) || 6) }}>{org.phone}</div> : null}
        {org.email ? <div className="truncate" style={{ fontSize: px(Number(org.email_pt) || 6) }}>{org.email}</div> : null}
      </div>

      <div className="absolute flex items-center justify-center rounded-full bg-white" style={{ top: px(77), left: px(61.5), width: px(30), height: px(30) }}>
        {org.logo_url ? (
          <img src={org.logo_url} alt="" className="object-contain" style={{ width: px(20), height: px(20) }} />
        ) : (
          <span className="font-bold" style={{ fontSize: px(13), lineHeight: lh(13), color: c.primary }}>{org.initial || (org.name || 'N').charAt(0).toUpperCase()}</span>
        )}
      </div>

      <div className="absolute truncate text-center" style={{ top: px(111), left: px(8), width: px(137), fontSize: px(10), lineHeight: lh(10), letterSpacing: px(0.3), color: c.primary }}>
        <b className="font-bold">{t('idCard.employee')}</b> {t('idCard.idCard')}
      </div>

      <Facts rows={m.rows?.back || []} colors={c} top={124} height={46} />

      <div className="absolute overflow-hidden" style={{ top: px(172), left: px(12), width: px(129), height: px(27), fontSize: px(5.5), lineHeight: `${px(8.8)}px`, color: '#334155' }}>
        <b className="font-bold" style={{ color: c.primary }}>{t('idCard.note')}</b> {m.terms}
      </div>

      <div className="absolute flex items-end justify-center" style={{ top: px(200), left: px(36), width: px(81), height: px(15) }}>
        {sig?.image ? <img src={sig.image} alt="" className="max-h-full max-w-full object-contain" /> : null}
      </div>
      <div
        className="absolute whitespace-nowrap text-center font-bold"
        style={{ top: px(215), left: px(36), width: px(81), borderTop: `1px solid ${c.secondary}`, paddingTop: px(1.5), fontSize: px(5.5), lineHeight: lh(5.5), letterSpacing: px(0.6), color: c.primary }}
      >
        {t('idCard.authorizedSignature')}
      </div>
    </CardShell>
  );
}

/* ------------------------------------------------------------------ PRINT */

/**
 * Print both sides from the rendered previews: clones the two card nodes
 * (the QR canvas becomes an image), copies the page's stylesheets so Tailwind
 * classes keep working, and puts one side per page for duplex printing.
 */
export function printIdCard(m) {
  const front = document.getElementById(ID_CARD_FRONT_ID);
  const back = document.getElementById(ID_CARD_BACK_ID);
  if (!front || !back) return false;
  const win = window.open('', '_blank', 'width=520,height=720');
  if (!win) return false;

  const cloneSide = (node) => {
    const clone = node.cloneNode(true);
    const canvases = node.querySelectorAll('canvas');
    clone.querySelectorAll('canvas').forEach((c, i) => {
      const img = win.document.createElement('img');
      img.src = canvases[i]?.toDataURL('image/png') || '';
      img.width = c.width;
      img.height = c.height;
      img.style.width = c.style.width;
      img.style.height = c.style.height;
      c.replaceWith(img);
    });
    clone.style.boxShadow = 'none';
    return clone.outerHTML;
  };

  const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map((el) => el.outerHTML).join('\n');
  const title = i18n.t('hr:idCard.printTitle', { id: m?.employee?.employee_id || '' }) + (m?.card?.serial ? i18n.t('hr:idCard.serialSuffix', { serial: m.card.serial }) : '');
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>${styles}
    <style>@page{margin:12mm} body{margin:0;background:#fff} .side{display:flex;justify-content:center;padding:24px;page-break-after:always} .side.last{page-break-after:auto}</style></head>
    <body><div class="side">${cloneSide(front)}</div><div class="side last">${cloneSide(back)}</div>
    <script>window.onload=function(){setTimeout(function(){window.print();window.close();},400);};<\/script></body></html>`);
  win.document.close();
  return true;
}
