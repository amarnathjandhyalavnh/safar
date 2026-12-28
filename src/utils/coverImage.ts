const MAX_COVER_WIDTH = 1400;
const MAX_COVER_HEIGHT = 540;
const MAX_INPUT_BYTES = 12 * 1024 * 1024; // 12 MB raw upload guard
export const MAX_COVER_DATA_URL_LENGTH = 850_000; // ~640 KB binary cap for localStorage

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function isValidCoverDataUrl(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length <= MAX_COVER_DATA_URL_LENGTH &&
    SAFE_IMAGE_DATA_URL_RE.test(val)
  );
}

/**
 * Resizes and compresses a user-selected image file into a lightweight JPEG data URL
 * suitable for storing directly in browser localStorage.
 */
export async function compressCoverImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Image is too large. Please pick a photo under 12 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image.'));
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(
    1,
    MAX_COVER_WIDTH / Math.max(1, img.naturalWidth),
    MAX_COVER_HEIGHT / Math.max(1, img.naturalHeight)
  );
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not supported in this browser.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Try progressive quality steps so large photos always fit comfortably in localStorage
  for (const quality of [0.8, 0.65, 0.5]) {
    const output = canvas.toDataURL('image/jpeg', quality);
    if (output.length <= MAX_COVER_DATA_URL_LENGTH) {
      return output;
    }
  }

  // Final smaller fallback for extremely noisy photos
  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = Math.max(1, Math.round(targetW * 0.65));
  fallbackCanvas.height = Math.max(1, Math.round(targetH * 0.65));
  const fCtx = fallbackCanvas.getContext('2d');
  if (fCtx) {
    fCtx.drawImage(canvas, 0, 0, fallbackCanvas.width, fallbackCanvas.height);
    const smallOutput = fallbackCanvas.toDataURL('image/jpeg', 0.55);
    if (smallOutput.length <= MAX_COVER_DATA_URL_LENGTH) {
      return smallOutput;
    }
  }

  throw new Error('Photo could not be compressed small enough. Try a simpler image.');
}
