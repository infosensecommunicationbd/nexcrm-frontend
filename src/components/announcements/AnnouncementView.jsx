import Badge from '../ui/Badge';
import { useTranslation } from 'react-i18next';

const SEVERITY_COLORS = { info: 'blue', success: 'green', warning: 'yellow', critical: 'red' };

function ExternalIcon({ className = 'h-3.5 w-3.5' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
    </svg>
  );
}

/**
 * The exact body an announcement renders with — used by BOTH the employee login
 * pop-up and the admin "View" so they look identical. Sits inside a centered
 * `Modal fitContent` (no body padding) which hugs this fixed-width card.
 *
 * Images render in a fixed 4:3 frame with object-cover (cropped to fill, never
 * letterboxed) so the picture always fills the card edge-to-edge with no white
 * space, regardless of the uploaded aspect ratio. Text sits below in a padded
 * block. A `link_url` makes the image a click-through link (new tab).
 */
export default function AnnouncementView({ announcement }) {
  const { t } = useTranslation('marketing');
  const a = announcement;
  if (!a) return null;

  const hasImages = Array.isArray(a.images) && a.images.length > 0;
  const hasText = a.title || (a.severity && a.severity !== 'info') || a.body;
  const link = a.link_url || null;
  const showTextBlock = hasText || (link && !hasImages);

  return (
    <div className="w-[34rem] max-w-[92vw]">
      {hasImages ? (
        <div className="flex flex-col">
          {a.images.map((img) => {
            const frame = (
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                <img
                  src={img.url}
                  alt={img.original_name || a.title || t('announcementView.altFallback')}
                  className="h-full w-full object-cover"
                />
                {link ? (
                  <span className="absolute bottom-3 end-3 inline-flex items-center gap-1 rounded-full bg-slate-900/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur transition-colors group-hover/al:bg-slate-900/80">
                    <ExternalIcon /> {t('announcementView.visit')}
                  </span>
                ) : null}
              </div>
            );
            return link ? (
              <a key={img.id} href={link} target="_blank" rel="noopener noreferrer" title={link} className="group/al block">
                {frame}
              </a>
            ) : (
              <div key={img.id}>{frame}</div>
            );
          })}
        </div>
      ) : null}

      {showTextBlock ? (
        <div className="space-y-2.5 px-6 py-5">
          {a.title ? (
            <h2 className="text-lg font-semibold leading-snug text-slate-900">{a.title}</h2>
          ) : null}

          {(a.severity && a.severity !== 'info') || a.is_pinned ? (
            <div className="flex flex-wrap items-center gap-2">
              {a.severity && a.severity !== 'info' ? (
                <Badge color={SEVERITY_COLORS[a.severity] || 'gray'}>{t(`enums.severity.${a.severity}`, { defaultValue: a.severity })}</Badge>
              ) : null}
              {a.is_pinned ? <Badge color="gray">{t('announcementView.pinned')}</Badge> : null}
            </div>
          ) : null}

          {a.body ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{a.body}</p>
          ) : null}

          {link && !hasImages ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700"
            >
              {t('announcementView.openLink')} <ExternalIcon className="h-4 w-4" />
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
