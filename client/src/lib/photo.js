// Gets a photo ready to upload: phone photos are often far bigger than the shop
// needs. Redrawing also drops hidden details such as where the photo was taken.
const MAX_SIDE = 1600;
export const MAX_BYTES = 5 * 1024 * 1024;

/** Fit width x height inside a square of `max`, never making it bigger. */
export function fitInside(width, height, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function preparePhoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`"${file.name}" could not be opened. Use a JPEG, PNG or WebP photo.`);
  }
  const { width, height } = fitInside(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  // JPEG has no see-through parts, so keep those photos in a format that does.
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.86));
  if (!blob || blob.size > MAX_BYTES)
    throw new Error(`"${file.name}" is too big. Try another one.`);
  return blob;
}
