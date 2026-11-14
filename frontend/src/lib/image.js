// Checks and compresses a photo in the browser before upload: the server limit is 5 MB,
// a phone photo is often 4-8 MB; resized to 1600 px it is usually 200-500 KB.
import { tr } from '../i18n/index.js';
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_INPUT_BYTES = 25 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function checkImage(file) {
  if (!file) return tr('Aucun fichier choisi.');
  if (!ACCEPTED_TYPES.includes(file.type)) return tr('Format non accepté : choisissez une photo JPEG, PNG ou WebP.');
  if (file.size > MAX_INPUT_BYTES) return tr('Photo trop lourde (25 Mo maximum avant compression).');
  return null;
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible')); };
    img.src = url;
  });
}

/** Returns { blob, type, width, height, originalSize } - always a JPEG (smallest for photos). */
export async function compressImage(file, { maxSide = 1600, quality = 0.82 } = {}) {
  const img = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.round(img.naturalWidth * scale);
  const height = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // transparent PNG -> white background in JPEG
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('Compression impossible');
  // Keep the original if compression did not help (already small JPEG).
  if (file.type === 'image/jpeg' && file.size <= blob.size && file.size <= MAX_UPLOAD_BYTES) {
    return { blob: file, type: file.type, width: img.naturalWidth, height: img.naturalHeight, originalSize: file.size };
  }
  return { blob, type: 'image/jpeg', width, height, originalSize: file.size };
}

export const kb = (bytes) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} ${tr('Mo')}` : `${Math.round(bytes / 1024)} ${tr('Ko')}`);
