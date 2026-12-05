import DOMPurify from 'dompurify';

// Tags/attrs we allow in email bodies (templates + AI drafts) and quote document
// rich text. DOMPurify removes everything else and strips dangerous URIs and
// inline event handlers — the robust guard for our innerHTML sinks.
const ALLOWED_TAGS = [
  'p', 'br', 'span', 'div', 'strong', 'b', 'em', 'i', 'u', 's',
  'ul', 'ol', 'li', 'a', 'h1', 'h2', 'h3', 'blockquote', 'hr', 'pre', 'code',
  'table', 'thead', 'tbody', 'tr', 'td', 'th',
  'img', 'figure',
];
const ALLOWED_ATTR = [
  'href', 'target', 'rel', 'style', 'class',
  'src', 'alt', 'width', 'height',
  'contenteditable', 'data-quote-image',
];

// Permit https/http images, relative /storage paths, and compressed data:image/* embeds
// used by the quote document editor.
const SAFE_URI = /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$)|data:image\/(?:png|jpeg|jpg|gif|webp);base64,)/i;

/** Sanitize untrusted HTML before inserting it via innerHTML. */
export function sanitizeHtml(html) {
  if (!html) return '';
  return DOMPurify.sanitize(String(html), {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ['target', 'contenteditable', 'data-quote-image'],
    ALLOWED_URI_REGEXP: SAFE_URI,
  });
}

/** Escape a plain string for safe interpolation into an HTML template. */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export default sanitizeHtml;
