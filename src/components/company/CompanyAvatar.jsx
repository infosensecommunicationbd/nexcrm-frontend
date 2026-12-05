import { useMemo, useState } from 'react';
import { getDomain, getFaviconUrl, getInitials } from './companyDisplay';

function cacheKey(domain, size) {
  return `nexcrm_company_favicon_${domain}_${size}`;
}

export default function CompanyAvatar({
  company,
  name,
  website,
  logoUrl,
  logoHidden,
  size = 32,
  className = '',
}) {
  const resolvedName = name || company?.name || '';
  const resolvedWebsite = website || company?.website || '';
  const resolvedLogo = logoUrl || company?.logo_url || company?.logoUrl || '';
  // When the company opted out of the auto-detected website logo, don't fall back
  // to the favicon — show initials instead.
  const hidden = logoHidden ?? company?.logo_hidden ?? false;
  const domain = getDomain(resolvedWebsite);
  const cached = useMemo(() => {
    if (!domain) return null;
    try {
      return localStorage.getItem(cacheKey(domain, size));
    } catch {
      return null;
    }
  }, [domain, size]);
  const [failed, setFailed] = useState(cached === 'failed');

  const src = resolvedLogo || (!hidden && !failed && domain ? (cached && cached !== 'failed' ? cached : getFaviconUrl(domain, size)) : '');
  const initials = getInitials(resolvedName);
  const style = { width: size, height: size, minWidth: size };

  if (src) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className={`rounded object-cover ${className}`}
        style={{ ...style, borderRadius: 4 }}
        onLoad={() => {
          if (!resolvedLogo && domain) {
            try { localStorage.setItem(cacheKey(domain, size), src); } catch { /* ignore */ }
          }
        }}
        onError={() => {
          setFailed(true);
          if (!resolvedLogo && domain) {
            try { localStorage.setItem(cacheKey(domain, size), 'failed'); } catch { /* ignore */ }
          }
        }}
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded bg-primary-100 text-primary-700 font-bold ${className}`}
      style={{ ...style, borderRadius: 4, fontSize: Math.max(10, Math.floor(size * 0.34)) }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
