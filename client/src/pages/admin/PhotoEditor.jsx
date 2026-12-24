import { useEffect, useRef, useState } from 'react';
import { MAX_BYTES } from '../../lib/photo.js';
import { drawPhoto, placePhoto, FRAME } from '../../lib/photoFrame.js';
import buttons from '../../components/Buttons.module.css';
import styles from './PhotoEditor.module.css';

const PREVIEW = { width: FRAME.width * 100, height: FRAME.height * 100 };
const START = { turns: 0, zoom: 1, x: 0, y: 0 };
const NUDGE = {
  ArrowLeft: [-0.03, 0],
  ArrowRight: [0.03, 0],
  ArrowUp: [0, -0.03],
  ArrowDown: [0, 0.03],
};

/** Turn, zoom and move one photo inside the shop's frame. onSave gets the new picture. */
export function PhotoEditor({ url, onSave, onClose }) {
  const dialog = useRef(null);
  const canvas = useRef(null);
  const drag = useRef(null);
  const [image, setImage] = useState(null);
  const [view, setView] = useState(START);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous'; // lets the browser save the edited copy
    img.onload = () => !cancelled && setImage(img);
    img.onerror = () => !cancelled && setError('The photo could not be opened. Try again.');
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    if (image) drawPhoto(canvas.current, image, view);
  }, [image, view]);

  const move = (dx, dy) =>
    setView((v) => {
      const photo = { width: image.naturalWidth, height: image.naturalHeight };
      const { x, y } = placePhoto(photo, PREVIEW, { ...v, x: v.x + dx, y: v.y + dy });
      return { ...v, x, y };
    });

  function onPointerDown(e) {
    if (!image || busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY };
  }
  function onPointerMove(e) {
    if (!drag.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    move((e.clientX - drag.current.x) / box.width, (e.clientY - drag.current.y) / box.height);
    drag.current = { x: e.clientX, y: e.clientY };
  }
  const stopDrag = () => (drag.current = null);

  async function save() {
    setBusy(true);
    setError('');
    try {
      const out = document.createElement('canvas');
      out.width = Math.max(600, Math.min(1200, image.naturalWidth));
      out.height = (out.width * FRAME.height) / FRAME.width;
      drawPhoto(out, image, view);
      const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/webp', 0.88));
      if (!blob || blob.size > MAX_BYTES) throw new Error('That photo is too big to save.');
      await onSave(blob);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="photo-editor-title"
      onCancel={(e) => busy && e.preventDefault()}
      onClose={onClose}
    >
      <h2 id="photo-editor-title" className={styles.title}>
        Edit photo
      </h2>
      <canvas
        ref={canvas}
        width={PREVIEW.width}
        height={PREVIEW.height}
        className={styles.canvas}
        tabIndex={0}
        role="img"
        aria-label="How the photo will look in the shop. Use the arrow keys to move it."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onKeyDown={(e) => {
          if (!NUDGE[e.key] || !image || busy) return;
          e.preventDefault();
          move(...NUDGE[e.key]);
        }}
      />
      <p className={styles.hint}>Zoom in, then drag the photo to move it.</p>

      <label className={styles.zoom}>
        Zoom
        <input
          type="range"
          min="1"
          max="3"
          step="0.05"
          value={view.zoom}
          disabled={!image || busy}
          onChange={(e) => setView((v) => ({ ...v, zoom: Number(e.target.value) }))}
        />
      </label>

      <div className={styles.row}>
        <button
          type="button"
          className={styles.tool}
          disabled={!image || busy}
          onClick={() => setView((v) => ({ ...v, turns: (v.turns + 1) % 4, x: 0, y: 0 }))}
        >
          Turn
        </button>
        <button
          type="button"
          className={styles.tool}
          disabled={!image || busy || view === START}
          onClick={() => setView(START)}
        >
          Start again
        </button>
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <div className={styles.row}>
        <button
          type="button"
          className={buttons.outline}
          disabled={busy}
          onClick={() => dialog.current.close()}
        >
          Cancel
        </button>
        <button
          type="button"
          className={buttons.primary}
          disabled={!image || busy || view === START}
          onClick={save}
        >
          {busy ? 'Saving…' : 'Save photo'}
        </button>
      </div>
    </dialog>
  );
}
