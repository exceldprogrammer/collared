import { useEffect, useRef } from 'react';
import styles from './SizeGuideSheet.module.css';

// Bottom sheet using the native <dialog>: focus trapping and Esc come for free.
export function SizeGuideSheet({ open, onClose, sizes }) {
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const rows = sizes.filter((s) => s.chestCm || s.lengthCm);

  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-labelledby="size-guide-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // tap on the backdrop
      }}
    >
      <div className={styles.inner}>
        <div className={styles.head}>
          <h2 id="size-guide-title" className={styles.title}>
            Size guide
          </h2>
          <button type="button" className={styles.close} onClick={onClose}>
            Close
          </button>
        </div>
        {rows.length === 0 ? (
          <p className={styles.note}>Size chart coming soon. Message us on WhatsApp for help.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Size</th>
                <th scope="col">Chest (cm)</th>
                <th scope="col">Length (cm)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.size}>
                  <th scope="row">{s.size}</th>
                  <td>{s.chestCm ?? '–'}</td>
                  <td>{s.lengthCm ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </dialog>
  );
}
