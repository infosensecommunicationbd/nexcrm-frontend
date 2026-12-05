/**
 * Small product image thumbnail with a neutral image-placeholder fallback.
 * Shared by the product pickers, the quote line-item editor, and the rendered
 * quote documents so the look is consistent. `size` is a Tailwind h-/w- pair.
 */
export default function ProductThumb({ url, size = 'h-8 w-8', rounded = 'rounded' }) {
  if (url) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        className={`${size} ${rounded} shrink-0 border border-slate-200 object-cover`}
      />
    );
  }
  return (
    <span className={`${size} ${rounded} flex shrink-0 items-center justify-center border border-slate-200 bg-slate-50 text-slate-300`}>
      <svg className="h-1/2 w-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 19.5h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z" />
      </svg>
    </span>
  );
}
