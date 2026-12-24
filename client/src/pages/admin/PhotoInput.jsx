import styles from './admin.module.css';

const TYPES = 'image/jpeg,image/png,image/webp';

/** A small button that picks one photo to use in place of another. */
export function ChangePhoto({ label, onPick, disabled }) {
  return (
    <label className={`${styles.iconButton} ${styles.changePhoto}`}>
      Change
      <input
        type="file"
        className="visually-hidden"
        aria-label={label}
        accept={TYPES}
        disabled={disabled}
        onChange={(e) => {
          const [file] = e.target.files;
          e.target.value = '';
          if (file) onPick(file);
        }}
      />
    </label>
  );
}

/** Pick one or more photos from the phone or computer. */
export function PhotoInput({ onPick, disabled }) {
  return (
    <label className={styles.photoInput}>
      <span className={styles.strong}>Add photos</span>
      <span className={styles.muted}>JPEG, PNG or WebP. Big photos are made smaller for you.</span>
      <input
        type="file"
        className="visually-hidden"
        accept={TYPES}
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
