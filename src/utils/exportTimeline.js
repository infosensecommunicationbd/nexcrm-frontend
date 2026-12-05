import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

/**
 * Export the Gantt/timeline DOM node to a PNG image or a PDF.
 *
 * The timeline lives in a horizontally-scrolling, vertically-capped container
 * (`overflow-auto max-h-[44rem]`), so a naive capture would only grab the visible
 * viewport. We instead capture the FULL content (`scrollWidth`/`scrollHeight`) by
 * telling html-to-image the true content size and relaxing the clip on the clone.
 *
 * html-to-image serialises the node into an SVG `<foreignObject>` and rasterises
 * it on a canvas. A cross-origin `<img>` WITHOUT CORS headers (e.g. an assignee
 * avatar served from a storage CDN) taints that canvas and aborts the whole
 * export — so we filter those images out of the capture (they're decorative).
 */

// Drop cross-origin images that would taint the export canvas; keep same-origin
// (incl. root-relative), data: and blob: sources (safe to rasterise). `src`/
// `currentSrc` are resolved absolute URLs, but resolve defensively anyway.
function keepNode(node) {
  if (node && node.tagName === 'IMG') {
    const src = node.currentSrc || node.src || '';
    if (!src || src.startsWith('data:') || src.startsWith('blob:')) return true;
    try {
      return new URL(src, window.location.href).origin === window.location.origin;
    } catch {
      return false;
    }
  }
  return true;
}

async function captureFull(node, { background = '#ffffff' } = {}) {
  const width = node.scrollWidth;
  const height = node.scrollHeight;
  return toPng(node, {
    width,
    height,
    backgroundColor: background,
    cacheBust: true,
    pixelRatio: 2,
    filter: keepNode,
    // Relax the clip so the clone renders its full content, not the scroll viewport.
    style: {
      maxHeight: 'none',
      maxWidth: 'none',
      overflow: 'visible',
      width: `${width}px`,
      height: `${height}px`,
    },
  });
}

function triggerDownload(dataUrl, filename) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

/**
 * Capture `node` and save it as `<filename>.png`.
 * @param {HTMLElement} node Timeline scroll container.
 * @param {string} filename Base filename (no extension).
 */
// i18n phase 2 note: the exported PDF/PNG body is a raster image of the live
// DOM, so its text automatically follows the UI language — there are no
// generated strings to translate here. The default base filename 'gantt' is
// a filename slug and intentionally stays as-is in every locale.
export async function exportTimelinePng(node, filename = 'gantt') {
  if (!node) return;
  const dataUrl = await captureFull(node);
  triggerDownload(dataUrl, `${filename}.png`);
}

/**
 * Capture `node` and save it as a single-page `<filename>.pdf` whose page is
 * sized to the captured image (faithful aspect ratio, zoomable). The longest
 * side is capped to stay within jsPDF's unit ceiling.
 * @param {HTMLElement} node Timeline scroll container.
 * @param {string} filename Base filename (no extension).
 */
export async function exportTimelinePdf(node, filename = 'gantt') {
  if (!node) return;
  const dataUrl = await captureFull(node);
  const img = await loadImage(dataUrl);

  // CSS px → PDF points (1px ≈ 0.75pt), then scale down if either side would
  // exceed jsPDF's ~14400pt limit so a very wide timeline still fits one page.
  const PX_TO_PT = 0.75;
  let w = img.naturalWidth * PX_TO_PT;
  let h = img.naturalHeight * PX_TO_PT;
  const MAX_PT = 14000;
  const scale = Math.min(1, MAX_PT / Math.max(w, h));
  w *= scale;
  h *= scale;

  const pdf = new jsPDF({ orientation: w >= h ? 'landscape' : 'portrait', unit: 'pt', format: [w, h] });
  pdf.addImage(dataUrl, 'PNG', 0, 0, w, h);
  pdf.save(`${filename}.pdf`);
}
