import styles from './BottomBar.module.css';

// White action bar, sticky to the bottom of the viewport.
// Pages can pass className to restyle it on wide screens (e.g. as an inline card).
export function BottomBar({ children, column = false, className = '' }) {
  return (
    <div className={`${styles.bar} ${column ? styles.column : ''} ${className}`}>{children}</div>
  );
}
