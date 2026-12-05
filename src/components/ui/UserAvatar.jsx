import { useEffect, useState } from 'react';

function getInitials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

const colorPalette = [
  'bg-primary-100 text-primary-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-sky-100 text-sky-700',
  'bg-violet-100 text-violet-700',
  'bg-teal-100 text-teal-700',
];

function pickColor(name) {
  if (!name) return colorPalette[0];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return colorPalette[hash % colorPalette.length];
}

function isLikelyValidUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /^(https?:\/\/|\/|data:image\/)/i.test(trimmed);
}

const UserAvatar = ({ user, size = 32, className = '' }) => {
  const dimensions = { width: `${size}px`, height: `${size}px` };
  const fontStyle = { fontSize: `${Math.max(10, Math.round(size * 0.4))}px` };
  const baseClass = `inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden ${className}`;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [user?.avatar_url]);

  if (!user) {
    return (
      <span className={`${baseClass} bg-slate-100 text-slate-400 font-semibold`} style={{ ...dimensions, ...fontStyle }}>
        ?
      </span>
    );
  }

  const showImage = !imgFailed && isLikelyValidUrl(user.avatar_url);

  if (showImage) {
    return (
      <img
        src={user.avatar_url}
        alt={user.name || ''}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className={`${baseClass} object-cover`}
        style={dimensions}
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <span
      className={`${baseClass} ${pickColor(user.name)} font-semibold`}
      style={{ ...dimensions, ...fontStyle }}
    >
      {getInitials(user.name)}
    </span>
  );
};

export default UserAvatar;
