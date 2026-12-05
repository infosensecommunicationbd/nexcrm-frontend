// Raster formats we can safely re-encode. GIF is excluded so animation is
// preserved; anything else passes through untouched.
const RESIZABLE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Downscale an oversized image on the client before upload. Images whose longest
 * edge is within `maxDimension` are returned unchanged; larger ones are scaled
 * down proportionally (never up — small images are left alone and the display's
 * object-cover scales them). PNG keeps its format (transparency); JPEG/WebP keep
 * theirs. Any failure falls back to the original file, so it never blocks upload.
 *
 * @param {File} file
 * @param {{maxDimension?: number, quality?: number}} [opts]
 * @returns {Promise<File>}
 */
export async function downscaleImage(file, { maxDimension = 1920, quality = 0.85 } = {}) {
  if (!file || !RESIZABLE_TYPES.includes(file.type)) return file;

  try {
    const img = await loadImage(await readAsDataUrl(file));
    const longest = Math.max(img.width, img.height);
    if (!longest || longest <= maxDimension) return file;

    const scale = maxDimension / longest;
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, w, h);

    const outType = file.type === 'image/png' ? 'image/png'
      : file.type === 'image/webp' ? 'image/webp'
      : 'image/jpeg';

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, outType, quality));
    if (!blob || blob.size >= file.size) return file; // no win — keep the original

    const ext = outType === 'image/png' ? 'png' : outType === 'image/webp' ? 'webp' : 'jpg';
    const name = file.name.replace(/\.[^.]+$/, '') + '.' + ext;
    return new File([blob], name, { type: outType, lastModified: file.lastModified });
  } catch {
    return file;
  }
}
