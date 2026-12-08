import styles from './Status.module.css';

// Simple loading / error message in the page's body style.
export function Status({ children }) {
  return <p className={styles.status}>{children}</p>;
}
