// Where a photo sits in the shop's 4:5 frame, for the photo editor.
export const FRAME = { width: 4, height: 5 };

/**
 * photo: { width, height } as stored; turns: quarter turns clockwise; zoom: 1 shows
 * the whole photo; x, y: how far it is moved, as a share of the frame.
 * Returns sizes in frame pixels, with x and y limited so no needless gap opens.
 */
export function placePhoto(photo, frame, { turns, zoom, x, y }) {
  const sideways = turns % 2 !== 0;
  const w = sideways ? photo.height : photo.width;
  const h = sideways ? photo.width : photo.height;
  const scale = Math.min(frame.width / w, frame.height / h) * zoom;
  const limit = (size, frameSize) => Math.abs(size * scale - frameSize) / 2 / frameSize;
  const clamp = (v, max) => Math.max(-max, Math.min(max, v));
  return {
    scale,
    x: clamp(x, limit(w, frame.width)),
    y: clamp(y, limit(h, frame.height)),
  };
}

export function drawPhoto(canvas, image, view) {
  const photo = { width: image.naturalWidth, height: image.naturalHeight };
  const { scale, x, y } = placePhoto(photo, canvas, view);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width * (0.5 + x), canvas.height * (0.5 + y));
  ctx.rotate((view.turns * Math.PI) / 2);
  ctx.scale(scale, scale);
  ctx.drawImage(image, -photo.width / 2, -photo.height / 2);
}
