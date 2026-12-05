import { useState } from 'react';

function hostFrom(url) {
  if (!url) return null;
  try {
    return new URL(url.startsWith('http') ? url : `https://${url}`).hostname;
  } catch {
    return null;
  }
}

// Deterministic soft color per name so the initials fallback looks intentional.
const COLORS = [
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-700',
  'bg-emerald-100 text-emerald-700',
  'bg-sky-100 text-sky-700',
  'bg-violet-100 text-violet-700',
  'bg-fuchsia-100 text-fuchsia-700',
];

/**
 * App logo for a vault item. Priority:
 *   1. a manually-uploaded custom icon (`iconUrl`, a data URI),
 *   2. the service favicon derived from the URL,
 *   3. a colored initials tile.
 */
export default function AppIcon({ name, url, iconUrl, size = 44 }) {
  const host = hostFrom(url);
  const [customFailed, setCustomFailed] = useState(false);
  const [faviconFailed, setFaviconFailed] = useState(false);
  const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';
  const color = COLORS[(name || '').length % COLORS.length];
  const imgClass = 'shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1.5';

  if (iconUrl && !customFailed) {
    return (
      <img src={iconUrl} alt="" onError={() => setCustomFailed(true)} style={{ width: size, height: size }} className={imgClass} />
    );
  }

  if (host && !faviconFailed) {
    return (
      <img
        src={`https://www.google.com/s2/favicons?domain=${host}&sz=64`}
        alt=""
        onError={() => setFaviconFailed(true)}
        style={{ width: size, height: size }}
        className={imgClass}
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={`flex shrink-0 items-center justify-center rounded-xl text-lg font-semibold ${color}`}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}
