// Leave-request supporting documents (e.g. a medical certificate): the file
// picker's accept list + size limit (mirrors the API rule) and an authenticated
// download that saves the file under a readable name with its real extension.
import api from '../services/api';

export const LEAVE_ATTACHMENT_ACCEPT = '.jpg,.jpeg,.png,.gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip,.rar';
export const LEAVE_ATTACHMENT_MAX_MB = 10;

/** Inline error for a picked file that the API would refuse, else null. */
export function leaveAttachmentError(file) {
  if (typeof File === 'undefined' || !(file instanceof File)) return null;
  if (file.size > LEAVE_ATTACHMENT_MAX_MB * 1024 * 1024) {
    return `The file can be at most ${LEAVE_ATTACHMENT_MAX_MB} MB.`;
  }
  return null;
}

const EXT_RE = /\.([a-z0-9]{1,5})$/i;

const MIME_EXT = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/csv': 'csv',
  'text/plain': 'txt',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/vnd.rar': 'rar',
  'application/x-rar-compressed': 'rar',
};

/**
 * Download filename for a leave's attachment: `leave-{id}-attachment`, plus the
 * extension when the attachment URL ends in a stored filename (older uploads).
 * New uploads resolve to the API download endpoint, so their extension is
 * filled in from the downloaded file instead (see downloadLeaveFile).
 */
export function leaveAttachmentFilename(leave) {
  const base = `leave-${leave?.id ?? 'request'}-attachment`;
  const last = String(leave?.attachment || '').split(/[?#]/)[0].split('/').pop() || '';
  const match = last.match(EXT_RE);
  return match ? `${base}.${match[1].toLowerCase()}` : base;
}

function extensionFrom(res) {
  const disposition = res?.headers?.['content-disposition'] || '';
  const named = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1] || '';
  const fromName = named.match(EXT_RE)?.[1];
  if (fromName) return fromName.toLowerCase();
  const type = String(res?.data?.type || '').split(';')[0].trim().toLowerCase();
  return MIME_EXT[type] || null;
}

/**
 * Fetch a Bearer-protected leave attachment (`url` relative to the API base,
 * no `/api` prefix) and save it. A `filename` without an extension gets one
 * from the response so the file opens in the right app.
 */
export async function downloadLeaveFile(url, filename = 'leave-attachment') {
  const res = await api.get(url, { responseType: 'blob' });
  let name = filename || 'leave-attachment';
  if (!EXT_RE.test(name)) {
    const ext = extensionFrom(res);
    if (ext) name = `${name}.${ext}`;
  }
  const blobUrl = window.URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
}
