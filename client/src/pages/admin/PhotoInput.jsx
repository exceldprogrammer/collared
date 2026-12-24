import styles from './admin.module.css';

/** Pick one or more photos from the phone or computer. */
export function PhotoInput({ onPick, disabled }) {
  return (
    <label className={styles.photoInput}>
      <span className={styles.strong}>Add photos</span>
      <span className={styles.muted}>JPEG, PNG or WebP. Big photos are made smaller for you.</span>
      <input
        type="file"
        className="visually-hidden"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={disabled}
        onChange={(e) => {
          const files = [...e.target.files];
          e.target.value = '';
          if (files.length > 0) onPick(files);
        }}
      />
    </label>
  );
}
