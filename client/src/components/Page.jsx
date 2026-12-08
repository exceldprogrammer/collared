import styles from './Page.module.css';

// Mobile column: full width up to 480px, centred on wider screens.
export function Page({ children }) {
  return <div className={styles.page}>{children}</div>;
}
