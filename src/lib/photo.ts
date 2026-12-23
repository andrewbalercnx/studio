/**
 * Getting a parent's photo ready to upload.
 *
 * A phone camera makes 3–12 MB photos, and the server refuses anything over 8 MB
 * (`PHOTO_TOO_LARGE`). Sending a 12 MP photo as base64 over mobile data is slow and buys nothing:
 * the appearance description and portrait work from far smaller images. So a large photo is
 * redrawn at most `MAX_PHOTO_EDGE` pixels on its long side as a JPEG. The browser applies the
 * EXIF rotation while drawing, so a phone held upright stays upright. A small photo, or one the
 * browser cannot decode (some HEIC files), is sent as it is and the server decides.
 */
import { fileToDataUrl } from '@/lib/api';

export const MAX_PHOTO_EDGE = 2048;
/** Below this a photo is sent untouched, whatever its pixel size. */
export const SHRINK_ABOVE_BYTES = 1.5 * 1024 * 1024;
const JPEG_QUALITY = 0.9;

/** The size to draw at: the long side at most `maxEdge`, never larger than the original. */
export function fitWithin(width: number, height: number, maxEdge = MAX_PHOTO_EDGE): { width: number; height: number } {
  const longSide = Math.max(width, height);
  if (longSide <= maxEdge) return { width, height };
  const scale = maxEdge / longSide;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** A data URL for `file`, shrunk first when it is large. */
export async function photoToDataUrl(file: File): Promise<string> {
  if (file.size <= SHRINK_ABOVE_BYTES || typeof createImageBitmap !== 'function') return fileToDataUrl(file);
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return fileToDataUrl(file);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } catch {
    return fileToDataUrl(file);
  }
}
