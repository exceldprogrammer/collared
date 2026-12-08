import styles from './SizeChips.module.css';

// S..XXL. A size with nothing available is disabled and shown "sold out".
export function SizeChips({ sizes, selected, onSelect }) {
  return (
    <div className={styles.row}>
      {sizes.map(({ size, available }) => {
        if (available <= 0) {
          return (
            <button
              key={size}
              type="button"
              disabled
              aria-label={`${size}, sold out`}
              className={`${styles.chip} ${styles.soldOut}`}
            >
              {size}
            </button>
          );
        }
        const isSelected = selected === size;
        return (
          <button
            key={size}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(size)}
            className={`${styles.chip} ${isSelected ? styles.selected : ''}`}
          >
            {size}
          </button>
        );
      })}
    </div>
  );
}
