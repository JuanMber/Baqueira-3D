// Turns a photo from the phone (gallery or camera) into a small square avatar, on the device.
// The result is a JPEG data URL of a few kilobytes, stored with the profile in the database:
// the free Firebase plan has no file storage.
import { MAX_AVATAR_CHARS, squareCrop } from '../lib/friends.js';

const AVATAR_PX = 128;
const JPEG_QUALITIES = [0.82, 0.7, 0.55];

/** Decodes the file honouring the camera's EXIF rotation. */
async function decode(file) {
  if ('createImageBitmap' in window) {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // Some formats only decode through <img>: fall through.
    }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return { image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) };
}

/**
 * @param {File} file
 * @returns {Promise<string>} data:image/jpeg;base64,…
 */
export async function avatarFromFile(file) {
  if (!file?.type?.startsWith('image/') || file.type === 'image/svg+xml') throw new Error('not-image');
  const { image, width, height, release } = await decode(file);
  try {
    if (!width || !height) throw new Error('not-image');
    const { sx, sy, size } = squareCrop(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_PX;
    canvas.height = AVATAR_PX;
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    // JPEG has no transparency: without a background, transparent pixels turn black.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, AVATAR_PX, AVATAR_PX);
    context.drawImage(image, sx, sy, size, size, 0, 0, AVATAR_PX, AVATAR_PX);
    for (const quality of JPEG_QUALITIES) {
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= MAX_AVATAR_CHARS) return url;
    }
    throw new Error('too-big');
  } finally {
    release();
  }
}
