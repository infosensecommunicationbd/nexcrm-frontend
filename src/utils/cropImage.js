/**
 * Render a react-easy-crop selection to a square JPEG File ready for upload.
 *
 * The crop is exported at the source's native pixels, capped to MAX_EDGE so we
 * never upload a needlessly huge file — the backend re-derives a 512px square
 * "main" + a 128px "thumb" from whatever it receives, so this only fixes framing
 * and keeps the upload light.
 */
const MAX_EDGE = 1024;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * @param {string} imageSrc  object URL of the picked file
 * @param {{x:number,y:number,width:number,height:number}} cropPixels  croppedAreaPixels from react-easy-crop (natural px)
 * @param {string} fileName
 * @param {string} [type='image/jpeg']  output MIME type. Pass 'image/png' to
 *   preserve transparency (e.g. a company logo); JPEG (the default) flattens any
 *   alpha onto an opaque background and is right for photos the backend re-squares.
 * @returns {Promise<File>} an image File of the requested type, keeping the
 *   crop's aspect ratio (square crops stay square; a 3:1 signature crop stays 3:1)
 */
export default async function getCroppedImg(imageSrc, cropPixels, fileName = 'photo.jpg', type = 'image/jpeg') {
  const image = await loadImage(imageSrc);
  const srcW = Math.max(1, Math.round(cropPixels.width));
  const srcH = Math.max(1, Math.round(cropPixels.height));
  const scale = Math.min(1, MAX_EDGE / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');

  ctx.drawImage(
    image,
    cropPixels.x,
    cropPixels.y,
    cropPixels.width,
    cropPixels.height,
    0,
    0,
    outW,
    outH,
  );

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.9));
  if (!blob) {
    throw new Error('Could not process the image. Please try a different file.');
  }

  return new File([blob], fileName, { type });
}
