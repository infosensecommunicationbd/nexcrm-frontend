import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const STAR = 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z';

function Star({ filled, half, size = 18, className = '' }) {
  const id = `half-${Math.random().toString(36).slice(2, 8)}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {half && (
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
            <stop offset="50%" stopColor="currentColor" />
            <stop offset="50%" stopColor="transparent" />
          </linearGradient>
        </defs>
      )}
      <path d={STAR} fill={filled ? 'currentColor' : half ? `url(#${id})` : 'none'} />
    </svg>
  );
}

export default function StarRating({
  value = 0,
  max = 5,
  size = 18,
  readOnly = false,
  showValue = false,
  onChange,
  className = '',
}) {
  const { t } = useTranslation('common');
  const [hover, setHover] = useState(null);
  const display = hover ?? value;

  const handle = (n) => {
    if (readOnly) return;
    onChange?.(n === value ? 0 : n);
  };

  return (
    <div className={`inline-flex items-center gap-1 ${className}`}>
      <div className="inline-flex text-amber-400">
        {Array.from({ length: max }).map((_, i) => {
          const n = i + 1;
          const filled = display >= n;
          const half = !filled && display >= n - 0.5;
          return (
            <button
              key={n}
              type="button"
              disabled={readOnly}
              onMouseEnter={() => !readOnly && setHover(n)}
              onMouseLeave={() => !readOnly && setHover(null)}
              onClick={() => handle(n)}
              className={`p-1.5 md:p-0 ${readOnly ? 'cursor-default' : 'cursor-pointer hover:scale-110 transition-transform'}`}
              aria-label={t('ui.starsAria', { count: n, max })}
            >
              <Star filled={filled} half={half} size={size} />
            </button>
          );
        })}
      </div>
      {showValue && value > 0 && (
        <span className="text-xs font-medium text-slate-600 ms-1">{Number(value).toFixed(1)}</span>
      )}
    </div>
  );
}
