import styles from './QuantityStepper.module.css';

export function QuantityStepper({ value, max, onChange, label }) {
  return (
    <div className={styles.stepper} role="group" aria-label={`Quantity for ${label}`}>
      <button
        type="button"
        aria-label="Remove one"
        className={styles.step}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        −
      </button>
      <span className={styles.value} aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        aria-label="Add one"
        className={styles.step}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}
