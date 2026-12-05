import { useTranslation } from 'react-i18next';
import fullLogo from '../../Logo/NexCRM full.png';
import markLogo from '../../Logo/NexCRM.png';
import fullLogoWhite from '../../Logo/NexCRM full-white.png';
import markLogoWhite from '../../Logo/NexCRM-white.png';

export default function BrandLogo({
  variant = 'full',
  white = false,
  className = '',
  alt,
  src,
}) {
  const { t } = useTranslation('common');
  const isMark = variant === 'mark';
  const defaultSource = isMark
    ? (white ? markLogoWhite : markLogo)
    : (white ? fullLogoWhite : fullLogo);
  // A custom org logo (when set) overrides the default NexCRM asset.
  const source = src || defaultSource;
  const fallbackAlt = isMark ? t('ui.logoMark') : 'NexCRM';

  return (
    <img
      src={source}
      alt={alt || fallbackAlt}
      className={`block object-contain ${className}`}
      draggable={false}
      // If a custom logo URL fails to load, fall back to the NexCRM asset.
      onError={src ? (e) => { e.currentTarget.src = defaultSource; } : undefined}
    />
  );
}
