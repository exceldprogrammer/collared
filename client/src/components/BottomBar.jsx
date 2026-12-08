import styles from './BottomBar.module.css';

// White action bar, sticky to the bottom of the viewport.
export function BottomBar({ children, column = false }) {
  return <div className={`${styles.bar} ${column ? styles.column : ''}`}>{children}</div>;
}
