// Profile pictures. A picked photo is cropped square and shrunk here before it
// is sent, so a 12 MB phone photo goes up as a few dozen kilobytes; the server
// still decodes and re-encodes whatever arrives (account_engine/avatar_image.py).
import { apiFetch, extractError } from '../api/client';

const SIDE = 512;
// Decoding a picture this large is already a bad time on a phone.
const MAX_PICK_BYTES = 25 * 1024 * 1024;

async function squareImage(file) {
  if (file.size > MAX_PICK_BYTES) throw new Error('That picture is too large. Pick one under 25 MB.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('That file is not a picture this browser can read.');
  }
  const crop = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(SIDE, crop);
  canvas.getContext('2d').drawImage(
    bitmap, (bitmap.width - crop) / 2, (bitmap.height - crop) / 2, crop, crop,
    0, 0, canvas.width, canvas.height,
  );
  bitmap.close();
  // A browser that cannot write WebP falls back to PNG, which the server takes too.
  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => (blob ? resolve(blob) : reject(new Error('That picture could not be prepared.'))),
    'image/webp', 0.9,
  ));
}

async function send(method, body) {
  const res = await apiFetch('/account/avatar', { method, body, headers: body ? { 'Content-Type': body.type } : {} });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(extractError(data, 'The picture could not be saved.'));
  window.dispatchEvent(new Event('crimson-profile'));
  return data.avatar_url;
}

export const uploadAvatar = async (file) => send('PUT', await squareImage(file));
export const removeAvatar = () => send('DELETE');
